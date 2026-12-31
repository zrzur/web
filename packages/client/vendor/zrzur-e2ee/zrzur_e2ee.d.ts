/* tslint:disable */
/* eslint-disable */

export class Device {
  free(): void;
  [Symbol.dispose](): void;
  groupInfo(group_id: Uint8Array): Uint8Array;
  keyPackage(): Uint8Array;
  safetyCode(group_id: Uint8Array): Uint8Array;
  createGroup(group_id: Uint8Array): void;
  /**
   * `group_id`: the chat the GroupInfo was asked for.
   * Returns [group id, commit, GroupInfo of the new epoch | undefined]
   */
  joinExternal(group_id: Uint8Array, group_info: Uint8Array): Array<any>;
  lastResortKeyPackage(): Uint8Array;
  constructor(identity: Uint8Array);
  /**
   * `group_id`: the chat the Welcome was delivered for
   */
  join(group_id: Uint8Array, welcome: Uint8Array): Uint8Array;
  /**
   * `{ kind: "text", sender, text }`, `{ kind: "changed" }` or
   * `{ kind: "removed" }`
   */
  read(group_id: Uint8Array, message: Uint8Array): object;
  /**
   * Close this device: its state is gone from memory
   */
  close(): void;
  /**
   * The group's epoch, as a number
   */
  epoch(group_id: Uint8Array): number;
  /**
   * Prepare a commit: add devices by KeyPackage, remove members by
   * identity. Returns [commit, welcome or undefined, GroupInfo of the new
   * epoch or undefined]; it counts only
   * after `confirm`, `discard` forgets it
   */
  change(group_id: Uint8Array, key_packages: Array<any>, remove: Array<any>): Array<any>;
  forget(group_id: Uint8Array): void;
  confirm(group_id: Uint8Array): void;
  discard(group_id: Uint8Array): void;
  encrypt(group_id: Uint8Array, plaintext: Uint8Array): Uint8Array;
  /**
   * The members' identities (Uint8Array each)
   */
  members(group_id: Uint8Array): Array<any>;
  /**
   * An empty commit that renews this device's keys (a new epoch, so a new
   * call key). Returns [commit, GroupInfo of the new epoch or undefined];
   * it counts only after `confirm`
   */
  refresh(group_id: Uint8Array): Array<any>;
  callKey(group_id: Uint8Array): Uint8Array;
  identity(): Uint8Array;
  hasGroup(group_id: Uint8Array): boolean;
}

export class Vault {
  private constructor();
  free(): void;
  [Symbol.dispose](): void;
  static fromWords(account: string, words: string, wrapped: Uint8Array): Vault;
  /**
   * Lock a device's state for the server
   */
  lockDevice(account: string, device_id: string, device: Device): Uint8Array;
  /**
   * Open a device's state the server returned
   */
  openDevice(account: string, device_id: string, locked: Uint8Array): Device;
  static fromPasskey(account: string, credential_id: Uint8Array, prf: Uint8Array, wrapped: Uint8Array): Vault;
  /**
   * Lock one message for the account's history archive
   */
  lockArchive(account: string, message: string, plain: Uint8Array): Uint8Array;
  /**
   * Open one message of the history archive
   */
  openArchive(account: string, message: string, locked: Uint8Array): Uint8Array;
  wrapForWords(account: string, words: string): Uint8Array;
  wrapForPasskey(account: string, credential_id: Uint8Array, prf: Uint8Array): Uint8Array;
  /**
   * Lock: the bundle key is wiped from memory
   */
  close(): void;
  /**
   * A new bundle key (switching encryption on)
   */
  static generate(): Vault;
}

export function newRecoveryWords(): string;

export function recoveryWordsValid(words: string): boolean;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly __wbg_device_free: (a: number, b: number) => void;
  readonly __wbg_vault_free: (a: number, b: number) => void;
  readonly device_callKey: (a: number, b: number, c: number, d: number) => void;
  readonly device_change: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  readonly device_close: (a: number) => void;
  readonly device_confirm: (a: number, b: number, c: number, d: number) => void;
  readonly device_createGroup: (a: number, b: number, c: number, d: number) => void;
  readonly device_discard: (a: number, b: number, c: number, d: number) => void;
  readonly device_encrypt: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  readonly device_epoch: (a: number, b: number, c: number, d: number) => void;
  readonly device_forget: (a: number, b: number, c: number, d: number) => void;
  readonly device_groupInfo: (a: number, b: number, c: number, d: number) => void;
  readonly device_hasGroup: (a: number, b: number, c: number) => number;
  readonly device_identity: (a: number, b: number) => void;
  readonly device_join: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  readonly device_joinExternal: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  readonly device_keyPackage: (a: number, b: number) => void;
  readonly device_lastResortKeyPackage: (a: number, b: number) => void;
  readonly device_members: (a: number, b: number, c: number, d: number) => void;
  readonly device_new: (a: number, b: number, c: number) => void;
  readonly device_read: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  readonly device_refresh: (a: number, b: number, c: number, d: number) => void;
  readonly device_safetyCode: (a: number, b: number, c: number, d: number) => void;
  readonly newRecoveryWords: (a: number) => void;
  readonly recoveryWordsValid: (a: number, b: number) => number;
  readonly vault_close: (a: number) => void;
  readonly vault_fromPasskey: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
  readonly vault_fromWords: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
  readonly vault_generate: () => number;
  readonly vault_lockArchive: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
  readonly vault_lockDevice: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
  readonly vault_openArchive: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
  readonly vault_openDevice: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
  readonly vault_wrapForPasskey: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
  readonly vault_wrapForWords: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  readonly __wbindgen_export: (a: number, b: number) => number;
  readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
  readonly __wbindgen_export3: (a: number) => void;
  readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
  readonly __wbindgen_export4: (a: number, b: number, c: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
* Instantiates the given `module`, which can either be bytes or
* a precompiled `WebAssembly.Module`.
*
* @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
*
* @returns {InitOutput}
*/
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
* If `module_or_path` is {RequestInfo} or {URL}, makes a request and
* for everything else, calls `WebAssembly.instantiate` directly.
*
* @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
*
* @returns {Promise<InitOutput>}
*/
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
