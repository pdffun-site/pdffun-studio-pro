import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import worker from "./worker.mjs";

const issuerPattern = /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.cloudflareaccess\.com$/;
const audiencePattern = /^[a-f0-9]{64}$/i;
const keySets = new Map();

function keysFor(issuer) {
  if (!keySets.has(issuer)) {
    keySets.set(issuer, createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer), {
      [customFetch]: (url, options) => globalThis.fetch(new Request(url, options)),
    }));
  }
  return keySets.get(issuer);
}

export async function verifyAccessJWT(token, issuer, audience, key = keysFor(issuer)) {
  await jwtVerify(token, key, { issuer, audience, algorithms: ["RS256"], requiredClaims: ["exp"] });
}

function reject(status) {
  return new Response(status === 401 ? "Staging access required" : "Staging access unavailable", {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export function createStagingWorker({ app = worker, verify = verifyAccessJWT } = {}) {
  return {
    async fetch(request, env, context) {
      const origin = new URL(request.url).origin;
      const issuer = env.CF_ACCESS_ISSUER;
      const audience = env.CF_ACCESS_AUDIENCE;
      if (!origin.startsWith("https://") || origin !== env.PUBLIC_ORIGIN ||
          !issuerPattern.test(issuer || "") || !audiencePattern.test(audience || "")) {
        return reject(503);
      }
      const token = request.headers.get("Cf-Access-Jwt-Assertion");
      if (!token || token.length > 8192) return reject(401);
      try {
        await verify(token, issuer, audience);
      } catch {
        return reject(401);
      }
      const headers = new Headers(request.headers);
      headers.delete("Cf-Access-Jwt-Assertion");
      headers.delete("Cf-Access-Authenticated-User-Email");
      headers.delete("Cf-Access-Client-Id");
      headers.delete("Cf-Access-Client-Secret");
      const cookies = (headers.get("cookie") || "").split(";").map(part => part.trim())
        .filter(part => part && !/^(?:CF_Authorization|CF_AppSession)=/i.test(part));
      if (cookies.length) headers.set("cookie", cookies.join("; "));
      else headers.delete("cookie");
      return app.fetch(new Request(request, { headers }), env, context);
    },
  };
}

export default createStagingWorker();
