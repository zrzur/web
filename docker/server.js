// Static server for the built web client (replaces `sirv` without cache
// headers, which made every visit re-download the whole app).
//
// - /assets/<release>/* (files Vite emitted, moved there by inject.js): cached
//   for a year, immutable. The release folder changes whenever the build or
//   any injected URL changes, so a name never gets new bytes.
// - other /assets/* (stable names in sub-folders such as assets/web/): a week.
// - emoji, badges, decorations and other static art: cached for 30 days.
// - index.html, serviceWorker.js, the web manifest and anything else: always
//   revalidated, so a new release reaches every browser on its next visit.
// - ETags on everything, so revalidation is a cheap 304.
// - Text files (JS, CSS, HTML, SVG, JSON) are gzipped once and kept in memory.
// - Unknown paths fall back to index.html (single-page app).
// - A real page policy (csp.js), built from the container's addresses and
//   the API root, read again every ten minutes. No CORS headers: nothing
//   on another site loads the app's files (Discover and Designs serve their
//   own copy).
const { createServer } = require("node:http");
const { contentSecurityPolicy, keepPolicyFresh } = require("./csp.js");
const { createHash } = require("node:crypto");
const { readFileSync, statSync, existsSync } = require("node:fs");
const { join, extname, resolve, sep, relative } = require("node:path");
const { gzipSync } = require("node:zlib");

const ROOT = resolve(process.argv[2] || "dist_injected");
const PORT = Number(process.env.PORT || 5000);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".map": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

const COMPRESSIBLE = /\.(html|js|mjs|css|json|webmanifest|svg|txt|map)$/i;

const LONG_LIVED = /^\/(emoji|badges|decorations|brand|assets_fallback|third-party|sounds)\//;

/** Cache-Control for a request path */
const RELEASE = /^\/assets\/[0-9a-f]{12}\//;

function cacheControl(path) {
  if (RELEASE.test(path)) return "public, max-age=31536000, immutable";
  if (path.startsWith("/assets/")) return "public, max-age=604800";
  if (LONG_LIVED.test(path)) return "public, max-age=2592000";
  return "no-cache";
}

// Files don't change while the container runs (inject.js ran before us),
// so keep each file's bytes and ETag after the first read.
const cache = new Map();
function load(file) {
  let entry = cache.get(file);
  if (!entry) {
    const body = readFileSync(file);
    const etag = `"${createHash("sha1").update(body).digest("base64url").slice(0, 22)}"`;
    const gzip =
      COMPRESSIBLE.test(file) && !file.endsWith(".map") && body.length > 1024
        ? gzipSync(body, { level: 9 })
        : null;
    entry = { body, etag, gzip: gzip && gzip.length < body.length ? gzip : null };
    // keep everything in memory except source maps (big, rarely asked for)
    if (!file.endsWith(".map")) cache.set(file, entry);
  }
  return entry;
}

// never a dotfile or dot-folder (.env, .git, …) that ended up in the build,
// except the public /.well-known/
const HIDDEN = /(^|\/)\.(?!well-known(\/|$))/;

function resolveFile(path) {
  if (HIDDEN.test(path)) return null;
  const file = join(ROOT, path);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return null;
  try {
    if (existsSync(file) && statSync(file).isFile()) return file;
  } catch {
    return null;
  }
  return null;
}

// the policy from the addresses alone until the API root has been read
let policy = contentSecurityPolicy(process.env);

const server = createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { allow: "GET, HEAD" });
    return res.end();
  }

  let path;
  try {
    path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }

  let file = resolveFile(path);
  // the cache rule and the headers follow the file that is really served,
  // not the raw request path ("/assets/..%2findex.html" is index.html)
  let servedPath = file ? "/" + relative(ROOT, file).split(sep).join("/") : path;
  if (!file) {
    // a missing asset is a real 404; anything else is a client-side route
    if (/\.[a-z0-9]+$/i.test(path) && !path.endsWith(".html")) {
      res.writeHead(404, { "x-content-type-options": "nosniff" });
      return res.end();
    }
    file = join(ROOT, "index.html");
    servedPath = "/index.html";
  }

  const { body, etag, gzip } = load(file);
  const headers = {
    "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
    "cache-control": cacheControl(servedPath),
    etag,
    "x-content-type-options": "nosniff",
    // scripts only from here, connections only to this instance's
    // services, and no other site may frame the app (clickjacking, e.g. the
    // OAuth "Authorize" page)
    "content-security-policy": policy,
    "permissions-policy":
      "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    vary: "accept-encoding",
  };
  // what runs here (version, commit): zrzur.com/source reads it from the
  // visitor's browser, so any site may read this one public file
  if (servedPath === "/build.json")
    headers["access-control-allow-origin"] = "*";

  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }

  const zipped = gzip && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
  const payload = zipped ? gzip : body;
  if (zipped) headers["content-encoding"] = "gzip";
  headers["content-length"] = payload.length;
  res.writeHead(200, headers);
  res.end(req.method === "HEAD" ? undefined : payload);
});

server.listen(PORT, process.env.HOST || "0.0.0.0", () => {
  console.log(`Serving ${ROOT} on port ${PORT}`);
});

// the voice nodes, files and captcha come from the API root: read it now,
// every 15-30 s until it answers, then every ten minutes (a failed read
// keeps the last policy)
let told = false;
keepPolicyFresh({
  env: process.env,
  onPolicy: (next) => (policy = next),
  onFirst: (ok) => {
    if (ok) console.log("Page policy: from the API root");
    else if (!told) console.log("Page policy: API root not reachable yet, addresses only; trying again");
    told = true;
  },
});
const sandbox = process.env.VITE_SANDBOX_DOMAIN?.trim();
if (sandbox && !policy.includes(`*.${sandbox}`))
  console.warn(`Page policy: VITE_SANDBOX_DOMAIN is not a plain host name on its own domain (${sandbox}); games are left out`);
