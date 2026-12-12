// Static server for the test, on 127.0.0.1 only
import { createServer } from "node:http"; import { readFile } from "node:fs/promises"; import { extname, join, normalize } from "node:path";
const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
createServer(async (req, res) => {
  const path = normalize(new URL(req.url, "http://x").pathname).replace(/^[\\/]+/, "");
  if (!/^(browser-test|pkg)[\\/]/.test(path)) { res.writeHead(404).end(); return; }
  try { const body = await readFile(join(root, path)); res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream",
    "content-security-policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'" }).end(body); }
  catch { res.writeHead(404).end(); }
}).listen(5199, "127.0.0.1", () => console.log("ready"));
