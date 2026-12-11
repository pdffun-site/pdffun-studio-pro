import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";

const root = resolve("dist");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json",
  ".wasm": "application/wasm", ".xml": "application/xml", ".txt": "text/plain",
};
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    let path = resolve(root, pathname === "/" ? "index.html" : "." + pathname);
    if (!path.startsWith(root + sep)) throw Error("Invalid path");
    if (!extname(path)) path += ".html";
    const file = await stat(path);
    if (!file.isFile()) throw Error("Missing file");
    response.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream" });
    createReadStream(path).pipe(response);
  } catch {
    response.writeHead(404).end("Page not found");
  }
}).listen(3417, "127.0.0.1");
