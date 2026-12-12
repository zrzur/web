// The web container's server: /build.json (version and commit of what runs)
// may be read by any site, for zrzur.com/source; nothing else gets that header.
// Run: node --test docker/server.test.js
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtempSync, writeFileSync } = require("node:fs");
const { createServer } = require("node:net");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const http = require("node:http");

function rawGet(port, path) {
  return new Promise((done, fail) => {
    http
      .get({ host: "127.0.0.1", port, path }, (res) => {
        res.resume();
        res.on("end", () => done(res));
      })
      .on("error", fail);
  });
}

function freePort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

test("build.json is served to any origin; other files are not", async () => {
  const root = mkdtempSync(join(tmpdir(), "zrzur-web-"));
  const build = {
    product: "Zrzur",
    component: "web",
    version: "26.2.0",
    commit: "a".repeat(40),
  };
  writeFileSync(join(root, "index.html"), "<!doctype html><title>x</title>");
  writeFileSync(join(root, "build.json"), JSON.stringify(build));
  writeFileSync(join(root, "manifest.json"), "{}");
  const port = await freePort();
  const server = spawn(process.execPath, [join(__dirname, "server.js"), root], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      VITE_API_URL: "http://127.0.0.1:9/",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise((done, fail) => {
      server.stdout.on(
        "data",
        (chunk) => String(chunk).includes("Serving") && done(),
      );
      server.once("exit", (code) => fail(new Error(`server exited ${code}`)));
    });
    const res = await fetch(`http://127.0.0.1:${port}/build.json`, {
      headers: { origin: "https://zrzur.com" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
    assert.equal(res.headers.get("cache-control"), "no-cache");
    assert.deepEqual(await res.json(), build);
    const other = await fetch(`http://127.0.0.1:${port}/manifest.json`);
    assert.equal(other.status, 200);
    assert.equal(other.headers.get("access-control-allow-origin"), null);
  } finally {
    server.kill();
  }
});

test("an encoded slash dot-dot path does not borrow a long cache from /assets/", async () => {
  const root = mkdtempSync(join(tmpdir(), "zrzur-web-"));
  writeFileSync(join(root, "index.html"), "<!doctype html><title>x</title>");
  const port = await freePort();
  const server = spawn(process.execPath, [join(__dirname, "server.js"), root], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      VITE_API_URL: "http://127.0.0.1:9/",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise((done, fail) => {
      server.stdout.on(
        "data",
        (chunk) => String(chunk).includes("Serving") && done(),
      );
      server.once("exit", (code) => fail(new Error(`server exited ${code}`)));
    });
    for (const p of [
      "/assets/..%2findex.html",
      "/assets/0123456789ab/..%2f..%2findex.html",
    ]) {
      // a raw request: fetch() would tidy the dots away before sending
      const res = await rawGet(port, p);
      assert.equal(res.statusCode, 200, p);
      assert.equal(res.headers["cache-control"], "no-cache", p);
    }
  } finally {
    server.kill();
  }
});

test("dotfiles in the build are never served", async () => {
  const root = mkdtempSync(join(tmpdir(), "zrzur-web-"));
  const { mkdirSync } = require("node:fs");
  writeFileSync(join(root, "index.html"), "<!doctype html><title>app</title>");
  writeFileSync(join(root, ".env"), "SECRET=leak");
  mkdirSync(join(root, ".git"));
  writeFileSync(join(root, ".git", "config"), "[core] leak");
  mkdirSync(join(root, ".well-known"));
  writeFileSync(join(root, ".well-known", "security.txt"), "Contact: x");
  const port = await freePort();
  const server = spawn(process.execPath, [join(__dirname, "server.js"), root], {
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", VITE_API_URL: "http://127.0.0.1:9/" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise((done, fail) => {
      server.stdout.on("data", (chunk) => String(chunk).includes("Serving") && done());
      server.once("exit", (code) => fail(new Error(`server exited ${code}`)));
    });
    const body = (path) =>
      new Promise((done, fail) => {
        http
          .get({ host: "127.0.0.1", port, path }, (res) => {
            let text = "";
            res.on("data", (c) => (text += c));
            res.on("end", () => done({ status: res.statusCode, text }));
          })
          .on("error", fail);
      });
    for (const p of ["/.env", "/.git/config", "/%2eenv", "/assets/../.env"]) {
      const res = await body(p);
      assert.ok(!res.text.includes("leak"), p);
    }
    assert.equal((await body("/.well-known/security.txt")).text, "Contact: x");
  } finally {
    server.kill();
  }
});
