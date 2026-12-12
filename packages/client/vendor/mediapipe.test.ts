import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  MEDIAPIPE_VENDOR_FILES,
  MEDIAPIPE_WASM_FILES,
  mediapipeWasmFolder,
} from "../scripts/rnnoiseAssets.mjs";

const vendor = resolve(__dirname, "mediapipe");
const sources = readFileSync(resolve(vendor, "SOURCES.md"), "utf8");

describe("vendored camera background model", () => {
  it("has the bytes recorded in SOURCES.md", () => {
    for (const file of MEDIAPIPE_VENDOR_FILES) {
      const hash = createHash("sha256")
        .update(readFileSync(resolve(vendor, file)))
        .digest("hex");
      expect(sources, file).toContain(hash);
    }
  });

  it("finds MediaPipe's WebAssembly in node_modules", () => {
    const folder = mediapipeWasmFolder();
    for (const file of MEDIAPIPE_WASM_FILES)
      expect(readFileSync(resolve(folder, file)).length, file).toBeGreaterThan(
        1000,
      );
  });
});
