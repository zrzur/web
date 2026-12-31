import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import init, { Device } from "./zrzur-e2ee/zrzur_e2ee.js";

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

  it("refuses an invitation for another chat, or for one it is in", async () => {
    await init({
      module_or_path: readFileSync(resolve(vendor, "zrzur_e2ee_bg.wasm")),
    });
    const bytes = (text: string) => new TextEncoder().encode(text);
    const read = (text: Uint8Array | undefined) =>
      new TextDecoder().decode(text);
    const chat = bytes("01CHAT");
    const other = bytes("01OTHER");
    const [layla, omar, stranger] = ["layla:1", "omar:1", "x:1"].map(
      (name) => new Device(bytes(name)),
    );
    const invite = (from: Device, group: Uint8Array) => {
      from.createGroup(group);
      const welcome = from.change(group, [omar.keyPackage()], [])[1];
      from.confirm(group);
      return welcome;
    };

    // made for one chat, delivered as another's
    const swapped = invite(stranger, other);
    expect(() => omar.join(chat, swapped)).toThrow();
    expect(omar.hasGroup(chat)).toBe(false);
    expect(omar.hasGroup(other)).toBe(false);

    omar.join(chat, invite(layla, chat));
    // a new group under the name of a chat this device is in
    const forged = invite(stranger, chat);
    expect(() => omar.join(chat, forged)).toThrow();
    const still = omar.read(chat, layla.encrypt(chat, bytes("still us")));
    expect(read(still.text)).toBe("still us");
  });
});
