import worker from "./worker.mjs";

const originPattern = /^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*\.workers\.dev$/;
const digestPattern = /^[a-f0-9]{64}$/;
const credentialPattern = /^pdffun-staging:([A-Za-z0-9_-]{43})$/;
const encoder = new TextEncoder();

function privateHeaders(source) {
  const headers = new Headers(source);
  headers.set("Cache-Control", "private, no-store");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return headers;
}

function reject(status, message) {
  const headers = privateHeaders({ "Content-Type": "text/plain; charset=utf-8" });
  if (status === 401) headers.set("WWW-Authenticate", 'Basic realm="PDFFun staging", charset="UTF-8"');
  return new Response(message, { status, headers });
}

async function validCredential(header, expectedHex) {
  const encoded = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header || "")?.[1];
  if (!encoded || encoded.length > 96) return false;
  let token;
  try {
    token = credentialPattern.exec(atob(encoded))?.[1];
  } catch {
    return false;
  }
  if (!token) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(token)));
  let difference = 0;
  for (let i = 0; i < digest.length; i++) {
    difference |= digest[i] ^ Number.parseInt(expectedHex.slice(i * 2, i * 2 + 2), 16);
  }
  return difference === 0;
}

export function createPasswordStagingWorker({ app = worker } = {}) {
  return {
    async fetch(request, env, context) {
      const url = new URL(request.url);
      const expected = env.STAGING_GATE_SHA256;
      if (!originPattern.test(url.origin) || url.origin !== env.PUBLIC_ORIGIN ||
          typeof expected !== "string" || !digestPattern.test(expected)) {
        return reject(503, "Staging unavailable");
      }
      if (!await validCredential(request.headers.get("Authorization"), expected)) {
        return reject(401, "Staging credentials required");
      }

      let path;
      try {
        path = decodeURIComponent(url.pathname).toLowerCase();
      } catch {
        return reject(400, "Invalid path");
      }
      if (request.headers.has("Service-Worker") ||
          ["/sw.js", "/install-app.js"].includes(path.replace(/\/+$/, ""))) {
        return reject(404, "Not found");
      }

      const headers = new Headers(request.headers);
      headers.delete("Authorization");
      const response = await app.fetch(new Request(request, { headers }), {
        ...env,
        USAGE_ANALYTICS_ENABLED: "false",
      }, context);
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: privateHeaders(response.headers),
      });
    },
  };
}

export default createPasswordStagingWorker();
