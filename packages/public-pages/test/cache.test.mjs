import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// SITE and DIST are read when the server module loads
const root = mkdtempSync(join(tmpdir(), "pp-cache-"));
const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });
writeFileSync(
  join(dist, "index.html"),
  "<html><head><title>app</title></head><body></body></html>",
);
process.env.SITE = "discover";
process.env.DIST = dist;
process.env.API_URL = "https://api.test";
process.env.PUBLIC_ORIGIN = "https://discover.test";

const ID = "01HZZZZZZZZZZZZZZZZZZZZZZZ";

const { handle } = await import("../src/server.mjs");

function call(url) {
  return new Promise((done) => {
    const out = { status: 0, body: "" };
    handle(
      { url, headers: {} },
      {
        writeHead(status) {
          out.status = status;
        },
        end(body) {
          out.body = String(body ?? "");
          done(out);
        },
      },
    );
  });
}

test("a server page is cached under the address as written, not lower-cased", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    // the API knows the server by its exact id only
    if (url.endsWith(`/discover/servers/${ID}`))
      return Response.json({
        _id: ID,
        name: "Cache Test Server",
        description: "A server",
        member_count: 3,
        language: "en",
      });
    return new Response("{}", { status: 404 });
  };
  try {
    const wrong = await call(`/${ID.toLowerCase()}`);
    assert.equal(wrong.status, 404);
    const right = await call(`/${ID}`);
    assert.equal(right.status, 200);
    assert.match(right.body, /Cache Test Server/);
  } finally {
    globalThis.fetch = realFetch;
  }
});
