// The page plays the server: it only ever holds locked bytes.
const results = []; const check = (ok, name) => results.push({ ok: !!ok, name });
function session() {
  const w = new Worker("/browser-test/worker.js", { type: "module" }); let n = 0; const wait = new Map();
  const ready = new Promise(r => w.addEventListener("message", e => e.data.ready && r(), { once: false }));
  w.onmessage = ({ data }) => { if (data.ready) return; const p = wait.get(data.id); wait.delete(data.id); data.ok ? p.res(data.value) : p.rej(new Error(data.error)); };
  const call = (op, args) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); w.postMessage({ id, op, args }); });
  return { ready, call, end: () => w.terminate() };
}
const prfSalt = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("zrzur e2ee prf v1")));
const ACCOUNT = "01LAYLA", DEVICE = "s1", GROUP = "01DMCHANNEL";
async function passkeyPrf(credentialId) {
  const got = await navigator.credentials.get({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), userVerification: "required",
    allowCredentials: credentialId ? [{ type: "public-key", id: credentialId }] : [],
    extensions: { prf: { eval: { first: prfSalt } } } } });
  const first = got.getClientExtensionResults().prf?.results?.first;
  return { credentialId: new Uint8Array(got.rawId), prf: first ? new Uint8Array(first) : null };
}
try {
  // 1. register a passkey with PRF (Windows Hello / phone / key: here a virtual authenticator)
  const created = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: "Zrzur test", id: location.hostname },
    user: { id: new TextEncoder().encode(ACCOUNT), name: "layla@example.test", displayName: "Layla" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    extensions: { prf: {} } } });
  check(created.getClientExtensionResults().prf?.enabled, "passkey created with PRF enabled");
  const first = await passkeyPrf(new Uint8Array(created.rawId));
  check(first.prf && first.prf.length === 32, "passkey gives a 32-byte PRF secret");

  // 2. two people, one encrypted chat
  const layla = session(), omar = session(); await layla.ready; await omar.ready;
  await layla.call("newDevice", { identity: "01LAYLA:s1" }); await omar.call("newDevice", { identity: "01OMAR:s1" });
  await layla.call("createGroup", { group: GROUP });
  const { welcome } = await layla.call("add", { group: GROUP, keyPackage: await omar.call("keyPackage") });
  check(await omar.call("join", { group: GROUP, welcome }) === GROUP, "omar joins the chat");
  const m1 = await layla.call("encrypt", { group: GROUP, text: "أهلين عمر 👋" });
  check(await omar.call("read", { group: GROUP, message: m1 }) === "أهلين عمر 👋", "omar reads layla in the browser");
  const key1 = await layla.call("callKey", { group: GROUP });
  check(key1 === await omar.call("callKey", { group: GROUP }), "both have the same call key");

  // 3. turn encryption on: wrap with the passkey and the words; the server keeps only locked bytes
  const on = await layla.call("turnOn", { account: ACCOUNT, ...first });
  check(on.words.split(" ").length === 12, "12 recovery words");
  const server = { passkeyWrap: on.passkeyWrap, recoveryWrap: on.recoveryWrap, locked: await layla.call("lock", { account: ACCOUNT, deviceId: DEVICE }) };
  const keyBytes = key1.match(/../g).map(h => parseInt(h, 16));
  const contains = (hay, needle) => { outer: for (let i = 0; i + needle.length <= hay.length; i++) { for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer; return true; } return false; };
  check(!contains(server.locked, keyBytes) && !contains(server.locked, new TextEncoder().encode("أهلين")), "locked state holds no key and no text");

  // 4. close the tab: the Worker and its keys are gone
  layla.end();

  // 5. come back: touch the passkey, unlock in a new Worker, keep talking
  const again = await passkeyPrf(first.credentialId);
  const layla2 = session(); await layla2.ready;
  await layla2.call("unlockWithPasskey", { account: ACCOUNT, deviceId: DEVICE, ...again, ...server });
  check(await layla2.call("callKey", { group: GROUP }) === key1, "after unlock the same chat keys are back");
  const m2 = await layla2.call("encrypt", { group: GROUP, text: "رجعت" });
  check(await omar.call("read", { group: GROUP, message: m2 }) === "رجعت", "omar reads layla after she unlocked");
  const m3 = await omar.call("encrypt", { group: GROUP, text: "welcome back" });
  check(await layla2.call("read", { group: GROUP, message: m3 }) === "welcome back", "layla reads omar after unlock");

  // 6. wrong secrets are refused
  const wrong = session(); await wrong.ready;
  let refused = false; try { await wrong.call("unlockWithPasskey", { account: ACCOUNT, deviceId: DEVICE, credentialId: again.credentialId, prf: new Uint8Array(32), ...server }); } catch { refused = true; }
  check(refused, "a wrong PRF secret is refused");
  refused = false; try { await wrong.call("unlockWithPasskey", { account: "01OTHER", deviceId: DEVICE, ...again, ...server }); } catch { refused = true; }
  check(refused, "another account cannot use layla's bundle");

  // 7. lost passkey: the words open it in yet another session
  const layla3 = session(); await layla3.ready;
  await layla3.call("unlockWithWords", { account: ACCOUNT, deviceId: DEVICE, words: on.words.toUpperCase(), ...server });
  check(await layla3.call("callKey", { group: GROUP }) === key1, "recovery words unlock the same keys");
  refused = false; try { await wrong.call("unlockWithWords", { account: ACCOUNT, deviceId: DEVICE, words: on.words.split(" ").reverse().join(" "), ...server }); } catch { refused = true; }
  check(refused, "wrong words are refused");

  // 8. nothing was written to the browser profile
  const dbs = await indexedDB.databases();
  check(dbs.length === 0 && localStorage.length === 0 && sessionStorage.length === 0 && (await caches.keys()).length === 0, "nothing stored in IndexedDB, localStorage or caches");
} catch (error) { results.push({ ok: false, name: "exception: " + (error?.message || error) }); }
window.__result = results;
