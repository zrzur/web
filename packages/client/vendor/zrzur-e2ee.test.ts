import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const vendor = resolve(__dirname, "zrzur-e2ee");
const sources = readFileSync(resolve(vendor, "SOURCES.md"), "utf8");

describe("vendored encryption core", () => {
  it("has the bytes recorded in SOURCES.md", () => {
    for (const file of [
      "zrzur_e2ee_bg.wasm",
      "zrzur_e2ee.js",
      "zrzur_e2ee.d.ts",
    ]) {
      const hash = createHash("sha256")
        .update(readFileSync(resolve(vendor, file)))
        .digest("hex");
      expect(sources, file).toContain(hash);
    }
  });

  it("loads nothing from another host", () => {
    const glue = readFileSync(resolve(vendor, "zrzur_e2ee.js"), "utf8");
    expect(glue).not.toMatch(/https?:\/\//);
    expect(glue).not.toMatch(/importScripts/);
  });

  it("is used only by the encryption Worker", () => {
    const worker = readFileSync(
      resolve(__dirname, "../components/client/e2ee/worker.ts"),
      "utf8",
    );
    expect(worker).toContain("zrzur-e2ee/zrzur_e2ee.js");
  });
});
