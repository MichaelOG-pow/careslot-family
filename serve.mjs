// Local static server for CareSlot Family with the CORS headers Render sends.
// Usage: node serve.mjs [port]
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] || 8090);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8" };
http.createServer(async (req, res) => {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Cache-Control": "no-store" };
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(root, path.normalize(p));
    if (!file.startsWith(root)) { res.writeHead(403, headers); return res.end(); }
    const s = await stat(file);
    if (!s.isFile()) throw new Error("not a file");
    if (file.endsWith("sandbox-worker.js")) headers["Content-Security-Policy"] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
    headers["Content-Type"] = types[path.extname(file)] || "application/octet-stream";
    res.writeHead(200, headers);
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, headers);
    res.end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log("serving on http://127.0.0.1:" + port + "/"));
