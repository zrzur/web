// Runs the WebAssembly build the way the web client's Worker will
import { readFile } from "node:fs/promises";
import init, { Device } from "../pkg/zrzur_e2ee.js";

await init({ module_or_path: await readFile(new URL("../pkg/zrzur_e2ee_bg.wasm", import.meta.url)) });
const enc = new TextEncoder(), dec = new TextDecoder();
const chat = enc.encode("01DMCHANNEL");
let failures = 0;
const check = (ok, name) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failures++; };

const layla = new Device(enc.encode("layla:s1"));
const omar = new Device(enc.encode("omar:s1"));
layla.createGroup(chat);
const [, welcome] = layla.change(chat, [omar.keyPackage()], []);
layla.confirm(chat);
check(dec.decode(omar.join(chat, welcome)) === "01DMCHANNEL", "omar joins from the welcome");

const sealed = layla.encrypt(chat, enc.encode("مرحبا يا عمر"));
check(!Buffer.from(sealed).includes(Buffer.from("مرحبا")), "ciphertext holds no plain text");
const got = omar.read(chat, sealed);
check(got.kind === "text" && dec.decode(got.text) === "مرحبا يا عمر" && dec.decode(got.sender) === "layla:s1", "omar reads layla's Arabic message, signed by layla:s1");
check(dec.decode(layla.read(chat, omar.encrypt(chat, enc.encode("hi"))).text) === "hi", "layla reads the reply");
check(layla.epoch(chat) === 1 && omar.members(chat).length === 2, "epoch 1, two members");
const omar2 = new Device(enc.encode("omar:s2"));
const [, joinCommit] = omar2.joinExternal(chat, layla.groupInfo(chat));
omar2.confirm(chat);
layla.read(chat, joinCommit); omar.read(chat, joinCommit);
check(dec.decode(layla.read(chat, omar2.encrypt(chat, enc.encode("tab 2"))).sender) === "omar:s2", "a second session joins by itself");
check(Buffer.from(layla.callKey(chat)).equals(Buffer.from(omar.callKey(chat))), "both get the same 32-byte call key");

const stranger = new Device(enc.encode("stranger:s1"));
stranger.createGroup(chat);
const [, forged] = stranger.change(chat, [omar.keyPackage()], []);
let kept = false; try { omar.join(chat, forged); } catch { kept = true; }
check(kept && dec.decode(omar.read(chat, layla.encrypt(chat, enc.encode("still us"))).text) === "still us", "a stranger's invitation never replaces the chat");

const bad = omar.encrypt(chat, enc.encode("x")); bad[bad.length - 1] ^= 1;
let refused = false; try { layla.read(chat, bad); } catch { refused = true; }
check(refused, "a tampered message is refused");

const t = performance.now();
for (let i = 0; i < 200; i++) omar.read(chat, layla.encrypt(chat, enc.encode("message " + i)));
console.log(`200 messages encrypted and decrypted in ${(performance.now() - t).toFixed(0)} ms`);
process.exit(failures ? 1 : 0);
