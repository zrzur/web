// One Worker = one person's session. Keys live only here, in WebAssembly memory.
import init, { Device, Vault, newRecoveryWords } from "/pkg/zrzur_e2ee.js";
await init({ module_or_path: "/pkg/zrzur_e2ee_bg.wasm" });
const enc = new TextEncoder(), dec = new TextDecoder();
let device = null, vault = null;
const ops = {
  newDevice: ({ identity }) => { device = new Device(enc.encode(identity)); },
  keyPackage: () => device.keyPackage(),
  createGroup: ({ group }) => device.createGroup(enc.encode(group)),
  add: ({ group, keyPackage }) => { const [commit, welcome] = device.change(enc.encode(group), [keyPackage], []); device.confirm(enc.encode(group)); return { commit, welcome }; },
  join: ({ group, welcome }) => dec.decode(device.join(enc.encode(group), welcome)),
  encrypt: ({ group, text }) => device.encrypt(enc.encode(group), enc.encode(text)),
  read: ({ group, message }) => { const out = device.read(enc.encode(group), message); return out.kind === "text" ? dec.decode(out.text) : null; },
  callKey: ({ group }) => Array.from(device.callKey(enc.encode(group))).map(b => b.toString(16).padStart(2, "0")).join(""),
  turnOn: ({ account, credentialId, prf }) => {
    vault = Vault.generate();
    const words = newRecoveryWords();
    return { words, passkeyWrap: vault.wrapForPasskey(account, credentialId, prf), recoveryWrap: vault.wrapForWords(account, words) };
  },
  lock: ({ account, deviceId }) => vault.lockDevice(account, deviceId, device),
  unlockWithPasskey: ({ account, credentialId, prf, passkeyWrap, deviceId, locked }) => {
    vault = Vault.fromPasskey(account, credentialId, prf, passkeyWrap);
    device = vault.openDevice(account, deviceId, locked);
  },
  unlockWithWords: ({ account, words, recoveryWrap, deviceId, locked }) => {
    vault = Vault.fromWords(account, words, recoveryWrap);
    device = vault.openDevice(account, deviceId, locked);
  },
};
onmessage = ({ data: { id, op, args } }) => {
  try { postMessage({ id, ok: true, value: ops[op](args || {}) }); }
  catch (error) { postMessage({ id, ok: false, error: String(error?.message || error) }); }
};
postMessage({ ready: true });
