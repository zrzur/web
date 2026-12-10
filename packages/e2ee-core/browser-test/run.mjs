// Drives a throwaway headless Chrome over CDP with a virtual passkey that supports PRF
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// CHROME: the browser to drive (default: Chrome's usual place on Windows)
const chrome = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
// a fresh, throwaway profile each run
const profile = mkdtempSync(join(tmpdir(), "zrzur-e2ee-browser-"));
const server = spawn(process.execPath, [new URL("./serve.mjs", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise(r => server.stdout.once("data", r));
const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${profile}`, "--no-first-run",
  "--disable-background-networking", "--disable-sync", "--disable-extensions", "--disable-component-update", "about:blank"], { stdio: "ignore" });
const stop = () => { try { browser.kill(); } catch {} try { server.kill(); } catch {} };
try {
  let targets;
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch("http://127.0.0.1:9333/json")).json(); if (targets.length) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  const page = targets.find(t => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let n = 0; const wait = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise((res, rej) => { const id = ++n; wait.set(id, m => m.error ? rej(new Error(method + ": " + m.error.message)) : res(m.result)); ws.send(JSON.stringify({ id, method, params })); });
  await cdp("WebAuthn.enable");
  await cdp("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", ctap2Version: "ctap2_1", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true } });
  await cdp("Page.navigate", { url: "http://localhost:5199/browser-test/index.html" });
  let result;
  for (let i = 0; i < 150 && !result; i++) { await new Promise(r => setTimeout(r, 200)); result = (await cdp("Runtime.evaluate", { expression: "window.__result", returnByValue: true })).result.value; }
  const version = (await cdp("Runtime.evaluate", { expression: "navigator.userAgent", returnByValue: true })).result.value.match(/Chrome\/[\d.]+/)?.[0];
  console.log(`browser: ${version}`);
  let failed = !result; for (const r of result || []) { console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name}`); if (!r.ok) failed = true; }
  if (!result) console.log("FAIL no result (timeout)");
  ws.close(); stop(); process.exit(failed ? 1 : 0);
} catch (error) { console.log("FAIL " + error.message); stop(); process.exit(1); }
