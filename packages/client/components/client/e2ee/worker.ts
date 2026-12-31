/// <reference lib="webworker" />
/**
 * The encryption Worker (proposal 0023): the only place that holds keys.
 *
 * The bundle key and the MLS state live in WebAssembly memory here. The page
 * sends and gets back only locked bytes, ciphertext and the text a person
 * reads; ending the Worker (lock, sign-out, closing the tab) wipes them.
 * The Worker writes nothing to IndexedDB, localStorage, caches or disk. (The
 * page may keep one wrap of the bundle key for a reload of the same tab:
 * `resume.ts`, under a device key deleted on lock and sign-out.)
 */
import init, {
  Device,
  Vault,
  newRecoveryWords,
  recoveryWordsValid,
} from "../../../vendor/zrzur-e2ee/zrzur_e2ee.js";
import wasmUrl from "../../../vendor/zrzur-e2ee/zrzur_e2ee_bg.wasm?url";

import type { WorkerOps } from "./protocol";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const bytes = (text: string) => encoder.encode(text);

let vault: Vault | undefined;
let device: Device | undefined;
let account = "";
let deviceId = "";

function needVault(): Vault {
  if (!vault) throw new Error("locked");
  return vault;
}

function needDevice(): Device {
  if (!device) throw new Error("no device");
  return device;
}

const ops: WorkerOps = {
  async start(args) {
    await init({ module_or_path: wasmUrl });
    account = args.account;
    deviceId = "";
    return true;
  },
  create() {
    vault = Vault.generate();
    const words = newRecoveryWords();
    return { words, recoveryWrap: vault.wrapForWords(account, words) };
  },
  wordsValid: ({ words }) => recoveryWordsValid(words),
  newRecoveryWrap() {
    const words = newRecoveryWords();
    return { words, recoveryWrap: needVault().wrapForWords(account, words) };
  },
  unlockWords({ words, wrap }) {
    vault = Vault.fromWords(account, words, wrap);
    return true;
  },
  unlockPasskey({ credentialId, prf, wrap }) {
    vault = Vault.fromPasskey(account, credentialId, prf, wrap);
    return true;
  },
  wrapPasskey: ({ credentialId, prf }) =>
    needVault().wrapForPasskey(account, credentialId, prf),
  openDevice({ locked, device: id }) {
    device = needVault().openDevice(account, id, locked);
    deviceId = id;
    return true;
  },
  newDevice({ device: id }) {
    needVault();
    device = new Device(bytes(`${account}:${id}`));
    deviceId = id;
    return true;
  },
  lockDevice: () => needVault().lockDevice(account, deviceId, needDevice()),
  keyPackages({ count }) {
    const out: Uint8Array[] = [];
    for (let i = 0; i < count; i++) out.push(needDevice().keyPackage());
    return out;
  },
  lastResortKeyPackage: () => needDevice().lastResortKeyPackage(),
  hasGroup: ({ group }) => !!device?.hasGroup(bytes(group)),
  epoch: ({ group }) => needDevice().epoch(bytes(group)),
  members: ({ group }) =>
    (needDevice().members(bytes(group)) as Uint8Array[]).map((member) =>
      decoder.decode(member),
    ),
  createGroup({ group }) {
    needDevice().createGroup(bytes(group));
    return true;
  },
  change({ group, keyPackages, remove }) {
    const [commit, welcome, groupInfo] = needDevice().change(
      bytes(group),
      keyPackages,
      remove.map(bytes),
    ) as [Uint8Array, Uint8Array | undefined, Uint8Array | undefined];
    return { commit, welcome, groupInfo };
  },
  refresh({ group }) {
    const [commit, groupInfo] = needDevice().refresh(bytes(group)) as [
      Uint8Array,
      Uint8Array | undefined,
    ];
    return { commit, groupInfo };
  },
  async callKey({ group }) {
    const id = bytes(group);
    const secret = needDevice().callKey(id);
    try {
      // the same import as LiveKit's createKeyMaterialFromBuffer, but not
      // extractable: the page and LiveKit's Worker get only this handle
      const key = await crypto.subtle.importKey(
        "raw",
        secret as Uint8Array<ArrayBuffer>,
        "HKDF",
        false,
        ["deriveBits", "deriveKey"],
      );
      return { key, epoch: needDevice().epoch(id) };
    } finally {
      secret.fill(0);
    }
  },
  confirm({ group }) {
    needDevice().confirm(bytes(group));
    return true;
  },
  discard({ group }) {
    needDevice().discard(bytes(group));
    return true;
  },
  forget({ group }) {
    needDevice().forget(bytes(group));
    return true;
  },
  groupInfo: ({ group }) => needDevice().groupInfo(bytes(group)),
  join: ({ group, welcome }) =>
    decoder.decode(needDevice().join(bytes(group), welcome)),
  joinExternal({ group, groupInfo }) {
    const [joined, commit, info] = needDevice().joinExternal(
      bytes(group),
      groupInfo,
    ) as [Uint8Array, Uint8Array, Uint8Array | undefined];
    return { group: decoder.decode(joined), commit, groupInfo: info };
  },
  encrypt: ({ group, text }) => needDevice().encrypt(bytes(group), bytes(text)),
  read({ group, message }) {
    const out = needDevice().read(bytes(group), message) as {
      kind: "text" | "changed" | "removed";
      sender?: Uint8Array;
      text?: Uint8Array;
    };
    return {
      kind: out.kind,
      sender: out.sender && decoder.decode(out.sender),
      text: out.text && decoder.decode(out.text),
    };
  },
  safetyCode: ({ group }) => needDevice().safetyCode(bytes(group)),
  archiveLock: ({ message, text }) =>
    needVault().lockArchive(account, message, bytes(text)),
  archiveOpen: ({ message, data }) =>
    decoder.decode(needVault().openArchive(account, message, data)),
};

self.onmessage = async ({ data }: MessageEvent) => {
  const { id, op, args } = data as {
    id: number;
    op: keyof WorkerOps;
    args: never;
  };
  try {
    const value = await (ops[op] as (args: unknown) => unknown)(args ?? {});
    self.postMessage({ id, ok: true, value });
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      error: String((error as Error)?.message ?? error),
    });
  }
};
