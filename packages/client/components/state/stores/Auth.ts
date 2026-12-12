import { CONFIGURATION } from "@revolt/common";

import { State } from "..";

import { AbstractStore } from ".";

export type Session = {
  _id: string;
  token: string;
  userId: string;
  valid: boolean;
};

/** Most accounts one device keeps signed in at once (as Discord) */
export const MAX_ACCOUNTS = 5;

/**
 * An account signed in on this device, shown in Switch accounts: its
 * session (the token stays in IndexedDB, never in localStorage) and what
 * the list shows of it until it is opened again
 */
export type SavedAccount = {
  session: Session;
  name?: string;
  username?: string;
  avatar?: string;
};

export type TypeAuth = {
  /**
   * Session information
   */
  session?: Session;

  /**
   * Every account signed in on this device, the active one included
   */
  accounts?: SavedAccount[];

  /**
   * Name of the signed-in person, to greet them before the server has answered
   */
  name?: string;
};

/**
 * Authentication details store
 */
export class Auth extends AbstractStore<"auth", TypeAuth> {
  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "auth");
  }

  /**
   * Hydrate external context
   */
  hydrate(): void {
    // a developer's token from .env.local: only in `vite dev`, never in a
    // build that could reach other people
    if (
      import.meta.env.DEV &&
      CONFIGURATION.DEVELOPMENT_TOKEN &&
      CONFIGURATION.DEVELOPMENT_USER_ID
    ) {
      this.setSession({
        _id: CONFIGURATION.DEVELOPMENT_SESSION_ID ?? "0",
        token: CONFIGURATION.DEVELOPMENT_TOKEN,
        userId: CONFIGURATION.DEVELOPMENT_USER_ID,
        valid: true,
      });
    }
  }

  /**
   * Generate default values
   */
  default(): TypeAuth {
    return {
      session: undefined,
    };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeAuth>): TypeAuth {
    const session = cleanSession(input.session);
    const name =
      session && typeof input.name === "string" ? input.name : undefined;

    const accounts: SavedAccount[] = [];
    if (Array.isArray(input.accounts)) {
      for (const entry of input.accounts as unknown[]) {
        if (!entry || typeof entry !== "object") continue;
        const saved = entry as Partial<SavedAccount>;
        const valid = cleanSession(saved.session);
        if (!valid) continue;
        if (accounts.some((a) => a.session.userId === valid.userId)) continue;
        accounts.push({
          session: valid,
          name: typeof saved.name === "string" ? saved.name : undefined,
          username:
            typeof saved.username === "string" ? saved.username : undefined,
          avatar: typeof saved.avatar === "string" ? saved.avatar : undefined,
        });
        if (accounts.length >= MAX_ACCOUNTS) break;
      }
    }

    // a device from before account switching: its one session is the list
    if (session) {
      const index = accounts.findIndex(
        (a) => a.session.userId === session.userId,
      );
      if (index === -1) {
        if (accounts.length >= MAX_ACCOUNTS) accounts.pop();
        accounts.unshift({ session, name });
      } else accounts[index] = { ...accounts[index], session };
    }

    return { session, name, accounts };
  }

  /**
   * Get current session.
   * @returns Session
   */
  getSession() {
    return this.get().session;
  }

  /**
   * Add a new session to the auth manager.
   * @param session Session
   */
  setSession(session: Session) {
    this.set("name", undefined!);
    this.set("session", session);
    this.#keep({ session });
  }

  /**
   * Every account signed in on this device, the active one first
   */
  getAccounts(): SavedAccount[] {
    const active = this.get().session?.userId;
    const list = this.get().accounts ?? [];
    return [
      ...list.filter((a) => a.session.userId === active),
      ...list.filter((a) => a.session.userId !== active),
    ];
  }

  /**
   * Whether one more account can be signed in on this device
   */
  canAddAccount() {
    return (this.get().accounts ?? []).length < MAX_ACCOUNTS;
  }

  /**
   * Remember how the active account looks, for the account list
   */
  describeActive(info: Omit<SavedAccount, "session">) {
    const session = this.get().session;
    if (!session) return;
    const saved = (this.get().accounts ?? []).find(
      (a) => a.session.userId === session.userId,
    );
    if (
      saved &&
      saved.name === info.name &&
      saved.username === info.username &&
      saved.avatar === info.avatar
    )
      return;
    this.#keep({ ...saved, ...info, session });
  }

  /**
   * Make another saved account the active one (the page reloads after)
   * @returns Whether that account is saved here
   */
  activate(userId: string) {
    const saved = (this.get().accounts ?? []).find(
      (a) => a.session.userId === userId,
    );
    if (!saved) return false;
    this.set("name", saved.name!);
    this.set("session", saved.session);
    return true;
  }

  /**
   * Leave the active account signed in but not open: the sign-in page
   * shows next, to add another account
   */
  deactivate() {
    this.set("name", undefined!);
    this.set("session", undefined!);
  }

  /**
   * Forget an account on this device
   */
  forgetAccount(userId: string) {
    this.set(
      "accounts",
      (this.get().accounts ?? []).filter((a) => a.session.userId !== userId),
    );
  }

  /** Put an account into the list, or update its entry */
  #keep(entry: SavedAccount) {
    const list = (this.get().accounts ?? []).filter(
      (a) => a.session.userId !== entry.session.userId,
    );
    // a new account past the limit pushes out the one not opened longest
    if (list.length >= MAX_ACCOUNTS) list.pop();
    this.set("accounts", [entry, ...list]);
  }

  /**
   * Name to greet the current session with
   */
  getName() {
    return this.get().name;
  }

  /**
   * Remember the name of the signed-in person
   * @param name Display name
   */
  setName(name: string) {
    if (this.get().session && this.get().name !== name) this.set("name", name);
  }

  /**
   * Remove existing session.
   */
  removeSession() {
    const userId = this.get().session?.userId;
    this.set("name", undefined!);
    this.set("session", undefined!);
    if (userId) this.forgetAccount(userId);
  }

  /**
   * Mark current session as valid
   */
  markValid() {
    const session = this.get().session;
    if (session && !session.valid) {
      this.set("session", "valid", true);
      this.#keep({
        ...(this.get().accounts ?? []).find(
          (a) => a.session.userId === session.userId,
        ),
        session: { ...session, valid: true },
      });
    }
  }
}

/** A stored session, or undefined when it is not a whole, checked one */
function cleanSession(input: unknown): Session | undefined {
  if (!input || typeof input !== "object") return undefined;
  const session = input as Partial<Session>;
  if (
    typeof session._id === "string" &&
    typeof session.token === "string" &&
    typeof session.userId === "string" &&
    session.valid
  )
    return {
      _id: session._id,
      token: session.token,
      userId: session.userId,
      valid: true,
    };
  return undefined;
}
