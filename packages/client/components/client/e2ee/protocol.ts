/**
 * What the page may ask the encryption Worker (`worker.ts`). Bytes travel as
 * Uint8Array; the page turns them into base64 for the server.
 */
type Op<Args, Result> = (args: Args) => Result | Promise<Result>;

export type ReadResult = {
  kind: "text" | "changed" | "removed";
  /** "<user id>:<session id>" of the device that sent a text */
  sender?: string;
  text?: string;
};

export interface WorkerOps {
  start: Op<{ account: string }, boolean>;
  /** Switching encryption on: a new bundle key and recovery words */
  create: Op<object, { words: string; recoveryWrap: Uint8Array }>;
  wordsValid: Op<{ words: string }, boolean>;
  newRecoveryWrap: Op<object, { words: string; recoveryWrap: Uint8Array }>;
  unlockWords: Op<{ words: string; wrap: Uint8Array }, boolean>;
  unlockPasskey: Op<
    { credentialId: Uint8Array; prf: Uint8Array; wrap: Uint8Array },
    boolean
  >;
  wrapPasskey: Op<{ credentialId: Uint8Array; prf: Uint8Array }, Uint8Array>;
  /** `device`: the device id the state was locked with */
  openDevice: Op<{ locked: Uint8Array; device: string }, boolean>;
  /** `device`: the new device's id */
  newDevice: Op<{ device: string }, boolean>;
  lockDevice: Op<object, Uint8Array>;
  keyPackages: Op<{ count: number }, Uint8Array[]>;
  /** A last-resort KeyPackage: kept, used when no other is left */
  lastResortKeyPackage: Op<object, Uint8Array>;
  hasGroup: Op<{ group: string }, boolean>;
  epoch: Op<{ group: string }, number>;
  members: Op<{ group: string }, string[]>;
  createGroup: Op<{ group: string }, boolean>;
  change: Op<
    { group: string; keyPackages: Uint8Array[]; remove: string[] },
    { commit: Uint8Array; welcome?: Uint8Array; groupInfo?: Uint8Array }
  >;
  /** An empty commit renewing this device's keys: a new epoch (a call starts) */
  refresh: Op<
    { group: string },
    { commit: Uint8Array; groupInfo?: Uint8Array }
  >;
  /**
   * The chat's call key at its current epoch (0029), as non-extractable HKDF
   * key material: the bytes never leave the Worker
   */
  callKey: Op<{ group: string }, { key: CryptoKey; epoch: number }>;
  confirm: Op<{ group: string }, boolean>;
  discard: Op<{ group: string }, boolean>;
  forget: Op<{ group: string }, boolean>;
  groupInfo: Op<{ group: string }, Uint8Array>;
  /** `group`: the chat the Welcome was delivered for; any other is refused */
  join: Op<{ group: string; welcome: Uint8Array }, string>;
  joinExternal: Op<
    { group: string; groupInfo: Uint8Array },
    { group: string; commit: Uint8Array; groupInfo?: Uint8Array }
  >;
  encrypt: Op<{ group: string; text: string }, Uint8Array>;
  read: Op<{ group: string; message: Uint8Array }, ReadResult>;
  safetyCode: Op<{ group: string }, Uint8Array>;
  archiveLock: Op<{ message: string; text: string }, Uint8Array>;
  archiveOpen: Op<{ message: string; data: Uint8Array }, string>;
}

export type OpArgs<K extends keyof WorkerOps> = Parameters<WorkerOps[K]>[0];
export type OpResult<K extends keyof WorkerOps> = Awaited<
  ReturnType<WorkerOps[K]>
>;
