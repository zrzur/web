import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { DEEPFILTER_FILES } from "../scripts/rnnoiseAssets.mjs";

const vendor = resolve(__dirname, "deepfilter");
const sources = readFileSync(resolve(vendor, "SOURCES.md"), "utf8");

describe("vendored DeepFilterNet", () => {
  it("has the bytes recorded in SOURCES.md", () => {
    for (const file of [
      "df_bg.wasm",
      "df.js",
      "DeepFilterNet3_onnx.bin",
      "LICENSE-MIT",
      "LICENSE-APACHE",
      "libdf.patch",
    ]) {
      const hash = createHash("sha256")
        .update(readFileSync(resolve(vendor, file)))
        .digest("hex");
      expect(sources, file).toContain(hash);
    }
  });

  it("is what copyAssets puts under /assets/deepfilter/", () => {
    expect(DEEPFILTER_FILES).toEqual([
      "DeepFilterWorklet.js",
      "DeepFilterWorker.js",
      "shim.js",
      "df.js",
      "df_bg.wasm",
      "DeepFilterNet3_onnx.bin",
      "LICENSE-MIT",
      "LICENSE-APACHE",
    ]);
  });

  it("loads nothing from another host", () => {
    for (const file of ["DeepFilterWorklet.js", "DeepFilterWorker.js", "shim.js", "df.js"]) {
      const code = readFileSync(resolve(vendor, file), "utf8");
      expect(code, file).not.toMatch(/https?:\/\//);
      expect(code, file).not.toMatch(/importScripts/);
    }
  });

  it("never names the model .gz (servers would unpack it on the way)", () => {
    expect(DEEPFILTER_FILES.some((f) => f.endsWith(".gz"))).toBe(false);
  });
});
