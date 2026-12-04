import { t } from "@lingui/core/macro";
import { detect } from "detect-browser";
import { Accessor, Setter, createMemo, createSignal } from "solid-js";

import {
  API,
  Client,
  ConnectionState,
  File,
  ProtocolV1,
} from "@zrzur/sdk/solid";

import type { OfflineData } from "./offline";

/** Phones open from the state this device kept, before the server answers */
const opensFromKept = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(max-width: 600px)").matches;

/**
 * Wider screens wait this long for the server's first answer, then open from
 * the kept state too. On a good line the answer is there well before; on a
 * slow one (it can take 5–15 s at 400 kbps) the lists show instead of a
 * loading screen, and are corrected when the answer comes.
 */
export const KEPT_START_WIDE_MS = 1500;

// Reading without a connection is not part of the files the app installs up
// front: it loads once someone is signed in (scripts/precacheShell.mjs)
const offlineParts = () => import("./offline");
/** Remove what an account kept on this device */
const forgetOfflineData = (userId: string | undefined) =>
  offlineParts()
    .then((parts) => parts.forgetOfflineData(userId))
    .catch(() => undefined);

import { ModalControllerExtended } from "@revolt/modal";
import type { State as ApplicationState } from "@revolt/state";
import type { Session } from "@revolt/state/stores/Auth";

import {
  ephemeralStorage,
  forgetStoredEphemeral,
} from "../app/interface/channels/text/interactions/ephemeralStorage";
import { forgetCreators } from "../common/lib/creatorCache";
import { stillFileUrlsWhenSaving } from "../common/lib/saveData";
import Instance from "../instance/Instance";
import { forgetRecentPlaces } from "../keybinds/recentPlaces";
import { diskGet, diskSet } from "../state/disk";
import { SYNCED_KEYS } from "../state/stores";
import type { Draft } from "../state/stores/Draft";
import type { AccountSettings } from "../state/stores/Sync";
import { attachIgnored, forgetIgnored, isIgnoredConversation } from "./ignored";
import { type MfaLoginOutcome, MfaLoginStep } from "./mfaLogin";
import { killServiceWorkerSubscription } from "./NotificationsController";
import { reconnectDelay } from "./reconnectDelay";

/** Where the drafts of an account that is not open wait on this device */
const accountDraftsKey = (userId: string) => `account-drafts:${userId}`;
/** Where the synced settings of an account that is not open wait */
const accountSettingsKey = (userId: string) => `account-settings:${userId}`;

// Save data: no avatar, icon or banner is asked for as its animated original
stillFileUrlsWhenSaving(File.prototype);

/** Tries of the first "does this account exist" question after the first */
const HELLO_RETRIES = 3;

export enum State {
  Ready = "Ready",
  LoggingIn = "Logging In",
  Onboarding = "Onboarding",
  AgeRequired = "Age Required",
  Error = "Error",
  Dispose = "Dispose",
  Connecting = "Connecting",
  Connected = "Connected",
  Disconnected = "Disconnected",
  Reconnecting = "Reconnecting",
  Offline = "Offline",
}

export enum TransitionType {
  LoginUncached = "uncached login",
  LoginCached = "cached login",
  SocketConnected = "socket connected",
  DeviceOffline = "device offline",
  DeviceOnline = "device online",
  PermanentFailure = "permanent failure",
  TemporaryFailure = "temporary failure",
  UserCreated = "user created",
  NoUser = "no user",
  AgeMissing = "age missing",
  AgeDeclared = "age declared",
  Cancel = "cancel",
  Dispose = "dispose",
  DisposeOnly = "dispose only",
  Dismiss = "dismiss",
  Ready = "ready",
  Retry = "retry",
  Logout = "logout",
}

export type Transition =
  | {
      type: TransitionType.LoginUncached | TransitionType.LoginCached;
      session: Session;
    }
  | {
      type: TransitionType.PermanentFailure;
      error: string;
    }
  | {
      type:
        | TransitionType.NoUser
        | TransitionType.UserCreated
        | TransitionType.AgeMissing
        | TransitionType.AgeDeclared
        | TransitionType.TemporaryFailure
        | TransitionType.SocketConnected
        | TransitionType.DeviceOffline
        | TransitionType.DeviceOnline
        | TransitionType.Cancel
        | TransitionType.Dismiss
        | TransitionType.Ready
        | TransitionType.Retry
        | TransitionType.Dispose
        | TransitionType.DisposeOnly
        | TransitionType.Logout;
    };

type PolicyAttentionRequired = [
  ProtocolV1["types"]["policyChange"][],
  () => Promise<void>,
];

class Lifecycle {
  #controller: ClientController;

  readonly state: Accessor<State>;
  #setStateSetter: Setter<State>;

  readonly loadedOnce: Accessor<boolean>;
  #setLoadedOnce: Setter<boolean>;

  readonly policyAttentionRequired: Accessor<
    undefined | PolicyAttentionRequired
  >;
  #policyAttentionRequired: Setter<undefined | PolicyAttentionRequired>;

  client: Client;

  #connectionFailures = 0;
  #permanentError: string | undefined;
  #retryTimeout: ReturnType<typeof setTimeout> | undefined;

  constructor(controller: ClientController) {
    this.#controller = controller;

    this.onState = this.onState.bind(this);
    this.onReady = this.onReady.bind(this);
    this.onPolicyChanges = this.onPolicyChanges.bind(this);

    const [state, setState] = createSignal(State.Ready);
    this.state = state;
    this.#setStateSetter = setState;

    const [loadedOnce, setLoadedOnce] = createSignal(false);
    this.loadedOnce = loadedOnce;
    this.#setLoadedOnce = setLoadedOnce;

    const [policyAttentionRequired, setPolicyAttentionRequired] = createSignal<
      undefined | PolicyAttentionRequired
    >(undefined);

    this.policyAttentionRequired = policyAttentionRequired;
    this.#policyAttentionRequired = setPolicyAttentionRequired;

    this.client = null!;
    this.dispose();

    // Nothing else reports the network coming back: without this the
    // Offline state never left until the page was reloaded.
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.onOnline);
    }
  }

  private onOnline = () =>
    this.transition({ type: TransitionType.DeviceOnline });

  /**
   * Stop listening to the browser (the controller is being unmounted)
   */
  destroy() {
    if (typeof window !== "undefined") {
      window.removeEventListener("online", this.onOnline);
    }
  }

  private dispose(logout = false) {
    // a failed request must not become an unhandled rejection
    if (logout) this.client.logout().catch(() => undefined);

    this.#offline?.detach();
    this.#offline = undefined;
    clearTimeout(this.#keptTimer);
    this.#keptTimer = undefined;
    this.client = this.#controller.instance.newClient();

    // a conversation with someone ignored is as quiet as a muted one
    // (ignored.ts): no unread mark, no count
    forgetIgnored();
    attachIgnored(this.client);
    this.client.options.channelIsMuted = (ch) =>
      this.#controller.state.notifications.isMuted(ch) ||
      isIgnoredConversation(ch);

    this.client.options.channelExclusiveMuted = (ch) =>
      this.#controller.state.notifications.isChannelMuted(ch) ||
      isIgnoredConversation(ch);

    this.client.events.on("state", this.onState);
    this.client.on("ready", this.onReady);
    // a resumed session: the missed events came again, no Ready follows
    this.client.on("resumed", this.onReady);
    this.client.on("policyChanges", this.onPolicyChanges);
  }

  /** Bumped on every state change, so a late answer is ignored */
  #helloToken = 0;
  /** Whether the server no longer knows the session */
  #sessionGone = false;
  /** Dispose without signing out on the server (a dismissed error) */
  #keepSession = false;

  /** Ask whether the account still has to be set up; retried with backoff */
  #hello(attempt: number) {
    const token = ++this.#helloToken;
    this.client.api.get("/onboard/hello").then(
      ({ onboarding }) => {
        if (token !== this.#helloToken) return;
        if (onboarding) {
          this.transition({ type: TransitionType.NoUser });
        } else {
          this.#connect();
        }
      },
      () => {
        if (token !== this.#helloToken) return;
        // Not asked yet: connecting blindly would be refused for a new
        // account (no user row yet) and drop a good session.
        if (attempt >= HELLO_RETRIES) {
          this.transition({
            type: TransitionType.PermanentFailure,
            error: "InternalError",
          });
          return;
        }
        this.#retryTimeout = setTimeout(
          () => {
            this.#retryTimeout = undefined;
            this.#hello(attempt + 1);
          },
          reconnectDelay(attempt + 1) * 1e3,
        );
      },
    );
  }

  /**
   * Connect; a client that cannot (no gateway address yet) is a temporary
   * failure. `resume`: after a drop, ask the gateway for the same session:
   * only the missed events come, not the whole first answer again (407 KB
   * for a busy account, 14 s on a 400 kbps line). A gateway that can't
   * resume answers with a full Ready, as before.
   */
  #connect(resume = false) {
    try {
      if (resume) this.client.connect({ resume: true });
      else this.client.connect();
    } catch {
      this.transition({ type: TransitionType.TemporaryFailure });
    }
  }

  #enter(nextState: State) {
    this.#helloToken++;
    if (nextState === State.Ready || nextState === State.LoggingIn) {
      this.#sessionGone = false;
    }
    if (import.meta.env.DEV) {
      console.info("[lifecycle] entering state", nextState);
    }

    this.#setStateSetter(nextState);

    // Clean up retry timer
    if (this.#retryTimeout) {
      clearTimeout(this.#retryTimeout);
      this.#retryTimeout = undefined;
    }

    switch (nextState) {
      case State.LoggingIn:
        this.#hello(0);
        break;
      case State.Connecting:
        this.#connect();
        break;
      case State.Reconnecting:
        this.#connect(true);
        break;
      case State.Connected:
        this.#controller.state.auth.markValid();
        this.#setLoadedOnce(true);
        this.#connectionFailures = 0;
        // what was written without a connection goes out now, in order
        void this.#controller.state.draft.flushOutbox(this.client);
        break;
      case State.Dispose:
        // an error dismissed with a session the server still knows must not
        // log it out
        this.dispose(!this.#keepSession);
        this.#keepSession = false;
        this.transition({
          type: TransitionType.Ready,
        });
        this.#setLoadedOnce(false);
        break;
      case State.Disconnected:
        this.#connectionFailures++;
        // no connection at the first try: start from what this device kept
        void this.#startFromKept();

        if (!navigator.onLine) {
          this.transition({
            type: TransitionType.DeviceOffline,
          });
        } else {
          const retryIn = reconnectDelay(this.#connectionFailures);

          console.info(
            "Will try to reconnect in",
            retryIn.toFixed(2),
            "seconds!",
          );

          this.#retryTimeout = setTimeout(() => {
            this.#retryTimeout = undefined;
            this.transition({
              type: TransitionType.Retry,
            });
          }, retryIn * 1e3);
        }
        break;
    }
  }

  transition(transition: Transition) {
    console.debug("Received transition", transition.type);

    if (transition.type === TransitionType.DisposeOnly) {
      this.dispose();
      return;
    }

    const currentState = this.state();
    switch (currentState) {
      case State.Ready:
        if (transition.type === TransitionType.LoginUncached) {
          this.client.useExistingSession({
            ...transition.session,
            user_id: transition.session.userId,
          });
          this.#keepOffline(transition.session.userId);

          this.#enter(State.LoggingIn);
        } else if (transition.type === TransitionType.LoginCached) {
          this.client.useExistingSession({
            ...transition.session,
            user_id: transition.session.userId,
          });
          this.#keepOffline(transition.session.userId);

          this.#enter(State.Connecting);
        }
        break;
      case State.LoggingIn:
        switch (transition.type) {
          case TransitionType.SocketConnected:
            this.#enter(State.Connected);
            break;
          case TransitionType.NoUser:
            this.#enter(State.Onboarding);
            break;
          case TransitionType.AgeMissing:
            this.#enter(State.AgeRequired);
            break;
          case TransitionType.PermanentFailure:
            this.#permanentError = transition.error;
            this.#enter(State.Error);
            break;
          case TransitionType.TemporaryFailure:
            this.#enter(State.Disconnected);
            break;
        }
        break;
      case State.Onboarding:
        if (transition.type === TransitionType.UserCreated) {
          this.#enter(State.Connecting);
        } else if (transition.type === TransitionType.Cancel) {
          this.#enter(State.Dispose);
        }
        break;
      // the server refuses everything until the account has a month and
      // year of birth: asked here, before anything else loads
      case State.AgeRequired:
        if (transition.type === TransitionType.AgeDeclared) {
          this.#enter(State.Connecting);
        } else if (
          transition.type === TransitionType.Cancel ||
          transition.type === TransitionType.Logout
        ) {
          this.#enter(State.Dispose);
        }
        break;
      case State.Error:
        if (transition.type === TransitionType.Dismiss) {
          this.#keepSession = !this.#sessionGone;
          this.#enter(State.Dispose);
        }
        break;
      case State.Dispose:
        if (transition.type === TransitionType.Ready) {
          this.#enter(State.Ready);
        }
        break;
      case State.Connecting:
        switch (transition.type) {
          case TransitionType.SocketConnected:
            this.#enter(State.Connected);
            break;
          case TransitionType.AgeMissing:
            this.#enter(State.AgeRequired);
            break;
          case TransitionType.TemporaryFailure:
            this.#enter(State.Disconnected);
            break;
          case TransitionType.PermanentFailure:
            this.#permanentError = transition.error;
            this.#enter(State.Error);
            break;
          case TransitionType.Logout:
            this.#enter(State.Dispose);
            break;
        }
        break;
      case State.Connected:
        switch (transition.type) {
          case TransitionType.TemporaryFailure:
            this.#enter(State.Disconnected);
            break;
          case TransitionType.Logout:
            this.#enter(State.Dispose);
            break;
        }
        break;
      case State.Disconnected:
        switch (transition.type) {
          case TransitionType.DeviceOffline:
            this.#enter(State.Offline);
            break;
          // the network is back: retry now instead of waiting out the backoff
          case TransitionType.DeviceOnline:
          case TransitionType.Retry:
            this.#enter(State.Reconnecting);
            break;
          case TransitionType.Logout:
            this.#enter(State.Dispose);
            break;
        }
        break;
      case State.Reconnecting:
        switch (transition.type) {
          case TransitionType.SocketConnected:
            this.#enter(State.Connected);
            break;
          case TransitionType.AgeMissing:
            this.#enter(State.AgeRequired);
            break;
          case TransitionType.TemporaryFailure:
            this.#enter(State.Disconnected);
            break;
          case TransitionType.PermanentFailure:
            // TODO: relay error
            this.#enter(State.Error);
            break;
          case TransitionType.Logout:
            this.#enter(State.Dispose);
            break;
        }
        break;
      case State.Offline:
        switch (transition.type) {
          case TransitionType.DeviceOnline:
            this.#enter(State.Reconnecting);
            break;
          case TransitionType.Retry:
            this.#enter(State.Reconnecting);
            break;
          case TransitionType.Logout:
            this.#enter(State.Dispose);
            break;
        }
        break;
    }

    if (currentState === this.state()) {
      console.error(
        "An unhandled transition occurred!",
        transition,
        "was received on",
        currentState,
      );
    }
  }

  /** What this client keeps for reading without a connection */
  #offline: OfflineData | undefined;
  /** Wider screens: opens from the kept state when the server is slow */
  #keptTimer: ReturnType<typeof setTimeout> | undefined;

  #keepOffline(userId: string) {
    this.#offline?.detach();
    this.#offline = undefined;
    clearTimeout(this.#keptTimer);
    this.#keptTimer = undefined;
    const asked = Date.now();
    const client = this.client;
    // the gateway may answer before the part has loaded: hold its state
    let early: unknown;
    const hold = (event: { type: string }) => {
      if (event.type === "Ready") early = event;
    };
    const events = client.events as unknown as {
      on(name: "event", listener: (event: { type: string }) => void): void;
      off?(name: "event", listener: (event: { type: string }) => void): void;
    };
    events.on("event", hold);
    void offlineParts()
      .then((parts) => {
        events.off?.("event", hold);
        // logged out or replaced while it loaded
        if (this.client !== client) return;
        this.#offline = parts.offlineDataFor(client, userId);
        if (early) this.#offline?.keepState(early);
        // The first connection already failed: start from what was kept.
        // Phones start from it at once, without waiting for the server: an
        // installed app is opened many times a day, and each time the
        // lists waited for several round trips (settings, sign-in, the
        // live connection and its first answer) before showing anything.
        // What was kept is corrected when the server answers, as after a
        // start without a connection.
        else if (this.#connectionFailures > 0 || opensFromKept())
          void this.#startFromKept();
        else
          this.#keptTimer = setTimeout(
            () => {
              this.#keptTimer = undefined;
              if (this.client === client) void this.#startFromKept();
            },
            Math.max(0, KEPT_START_WIDE_MS - (Date.now() - asked)),
          );
      })
      .catch(() => events.off?.("event", hold));
  }

  /**
   * The first connection failed (no network, or the server cannot be
   * reached): show the app with the state kept at the last connection. The
   * lifecycle stays where it is, so the connection is tried again as usual
   * and the kept state is corrected when the gateway answers.
   */
  async #startFromKept() {
    const offline = this.#offline;
    if (!offline || this.loadedOnce()) return;
    // the server may answer while the kept state is being read: its answer
    // wins, and the older kept one is not put over it
    const restored = await offline
      .restore(() => !this.loadedOnce() && this.#offline === offline)
      .catch(() => false);
    // connected, or logged out, while the kept state was being read
    if (!restored || this.loadedOnce() || this.#offline !== offline) return;
    const user = this.client.user;
    if (user) this.#controller.state.auth.setName(user.displayName);
    this.#setLoadedOnce(true);
  }

  private onReady() {
    // the kept state on its way in is not the gateway's answer
    if (this.#offline?.restoring) return;
    const user = this.client.user;
    if (user) {
      this.#controller.state.auth.setName(user.displayName);
      // how the account looks in Switch accounts
      this.#controller.state.auth.describeActive({
        name: user.displayName,
        username: user.username,
        avatar: user.avatarURL,
      });
    }

    this.transition({
      type: TransitionType.SocketConnected,
    });
  }

  private onPolicyChanges(
    changes: ProtocolV1["types"]["policyChange"][],
    ack: () => Promise<void>,
  ) {
    this.#policyAttentionRequired([
      changes,
      () => ack().then(() => this.#policyAttentionRequired(undefined)),
    ]);
  }

  private onState(state: ConnectionState) {
    switch (state) {
      case ConnectionState.Disconnected:
        if (this.client.events.lastError) {
          if (this.client.events.lastError.type === "server") {
            const type = this.client.events.lastError.data.type as string;
            if (type === "InvalidSession") {
              this.#sessionGone = true;
              forgetCreators();
              forgetRecentPlaces();
              // the session ended elsewhere: what this account kept goes too
              void forgetOfflineData(
                this.#controller.state.auth.getSession()?.userId,
              );
              this.#controller.state.auth.removeSession();
            }

            if (type === "AgeNotDeclared") {
              this.transition({ type: TransitionType.AgeMissing });
              break;
            }

            // the server had a problem of its own: the session may be fine,
            // so try again with backoff instead of ending it
            if (type === "DatabaseError" || type === "InternalError") {
              this.transition({ type: TransitionType.TemporaryFailure });
              break;
            }

            this.transition({
              type: TransitionType.PermanentFailure,
              error: this.client.events.lastError.data.type,
            });

            break;
          }
        }

        this.transition({
          type: TransitionType.TemporaryFailure,
        });

        break;
    }
  }

  /**
   * Get the permanent error
   */
  get permanentError() {
    return this.#permanentError!;
  }
}

/**
 * Controls lifecycle of clients
 */
export default class ClientController {
  /**
   * API Client
   */
  readonly api: API.API;

  /**
   * Lifecycle
   */
  readonly lifecycle: Lifecycle;

  /**
   * Reference to application state
   */
  readonly state: ApplicationState;

  isLoggedIn: Accessor<boolean>;

  /** Stoat instance the client belongs to. Also accessible via `useInstance()` */
  readonly instance: Instance;

  /**
   * Construct new client controller
   */
  constructor(state: ApplicationState, instance: Instance) {
    this.state = state;
    this.instance = instance;
    this.api = new API.API({
      baseURL: instance.apiUrl,
    });

    this.lifecycle = new Lifecycle(this);

    this.login = this.login.bind(this);
    this.logout = this.logout.bind(this);
    this.selectUsername = this.selectUsername.bind(this);
    this.declareAge = this.declareAge.bind(this);
    this.isError = this.isError.bind(this);

    //A memo to prevent isLoggedIn from bouncing when reconnecting
    this.isLoggedIn = createMemo(() =>
      [
        State.Connecting,
        State.Connected,
        State.Disconnected,
        State.Offline,
        State.Reconnecting,
      ].includes(this.lifecycle.state()),
    );

    this.loginCached();
  }

  isError() {
    return this.lifecycle.state() === State.Error;
  }

  loginCached() {
    const session = this.state.auth.getSession();
    if (!session) return;
    this.lifecycle.transition({
      type: TransitionType.LoginCached,
      session,
    });
  }

  /**
   * Login given a set of credentials
   * @param credentials Credentials
   */
  async login(
    credentials: API.DataLogin,
    modals: ModalControllerExtended,
    /** The sign-in card asks for the code itself, in its own place */
    askCode?: (
      methods: API.MFAMethod[],
      submit: (response: API.MFAResponse) => Promise<MfaLoginOutcome>,
    ) => Promise<MfaLoginOutcome | undefined>,
  ) {
    const browser = detect();

    // Generate a friendly name for this browser
    let friendly_name;
    if (browser) {
      let { name, os } = browser as { name: string; os: string };
      if (name === "ios") {
        name = "safari";
      } else if (name === "fxios") {
        name = "firefox";
      } else if (name === "crios") {
        name = "chrome";
      } else if (os === "Mac OS" && navigator.maxTouchPoints > 0) {
        os = "iPadOS";
      }

      friendly_name = t`Zrzur for Web (${name} on ${os})`;
    } else {
      friendly_name = t`Zrzur for Web (unknown device)`;
    }

    // Try to login with given credentials
    let session = await this.api.post("/auth/session/login", {
      ...credentials,
      friendly_name,
    });

    // Prompt for MFA verification if necessary. The dialog sends each answer
    // itself and says in its own words what went wrong; a refused answer is
    // followed by a new ticket (see MfaLoginStep), so a ticket that ran out
    // or used its three tries never keeps the dialog coming back.
    if (session.result === "MFA") {
      // the password was right, so a captcha (single use) is not asked again
      const { captcha: _captcha, ...again } = credentials as API.DataLogin & {
        captcha?: string;
      };
      const step = new MfaLoginStep(
        session.ticket,
        (answer) =>
          this.api.post("/auth/session/login", { ...answer, friendly_name }),
        () =>
          this.api.post("/auth/session/login", {
            ...(again as API.DataLogin),
            friendly_name,
          }),
      );

      const allowed_methods = session.allowed_methods;
      const outcome: MfaLoginOutcome | undefined = askCode
        ? await askCode(allowed_methods, (response) => step.answer(response))
        : await new Promise((callback) =>
            modals.openModal({
              type: "mfa_flow",
              state: "login",
              available_methods: allowed_methods,
              submit: (response) => step.answer(response),
              callback,
            }),
          );

      if (!outcome) throw "Cancelled";
      // back to the password form, which shows why
      if (outcome.type === "restart") throw outcome.error;
      session = outcome.session;
    }

    if (session.result === "Disabled") {
      // Zrzur's own page says why (FlowRestricted), never a browser alert
      throw {
        type: "AccountRestricted",
        restriction: (session as { restriction?: unknown }).restriction,
      };
    }

    const createdSession = {
      _id: session._id,
      token: session.token,
      userId: session.user_id,
      valid: false,
    };

    this.state.auth.setSession(createdSession);
    this.lifecycle.transition({
      type: TransitionType.LoginUncached,
      session: createdSession,
    });
  }

  /**
   * Enter with a session the server has just made: signing up from an invite
   * link answers with one, so there is no log-in step
   */
  enterWithSession(session: { _id: string; token: string; user_id: string }) {
    const createdSession = {
      _id: session._id,
      token: session.token,
      userId: session.user_id,
      valid: false,
    };

    this.state.auth.setSession(createdSession);
    this.lifecycle.transition({
      type: TransitionType.LoginUncached,
      session: createdSession,
    });
  }

  /**
   * Declare the month and year of birth the server waits for, then connect
   * @param birthMonth Year and month of birth, `YYYY-MM`
   * @returns The age group the server worked out
   */
  async declareAge(birthMonth: string) {
    const age = await this.lifecycle.client.account.changeAge(birthMonth);
    // below the minimum the server stores nothing and answers with an error
    this.lifecycle.transition({ type: TransitionType.AgeDeclared });
    return age;
  }

  async selectUsername(username: string) {
    await this.instance.client.api.post("/onboard/complete", {
      username,
    });

    this.lifecycle.transition({
      type: TransitionType.UserCreated,
    });
  }

  logout() {
    const userId = this.state.auth.getSession()?.userId;
    forgetCreators();
    // places this account visited (the quick switcher's recent list)
    forgetRecentPlaces();
    // private bot answers kept for a reload belong to this account only
    forgetStoredEphemeral(ephemeralStorage());
    this.state.settings.resetNotificationsState();
    killServiceWorkerSubscription(this.instance.client, true);
    // what this account kept for reading offline, and what it was writing
    void forgetOfflineData(this.state.auth.getSession()?.userId);
    this.state.draft.forgetAccount();
    this.state.auth.removeSession();
    if (userId) {
      void diskSet(accountDraftsKey(userId), null);
      void diskSet(accountSettingsKey(userId), null);
    }

    // another account is signed in on this device: open it instead of the
    // sign-in page, after the server has ended this session
    const next = this.state.auth.getAccounts()[0];
    if (next) {
      void (async () => {
        await this.lifecycle.client.logout().catch(() => undefined);
        await this.#openAccount(next.session.userId);
      })();
      return;
    }

    this.lifecycle.transition({
      type: TransitionType.Logout,
    });
  }

  /**
   * Open another account signed in on this device. Everything this account
   * keeps in the page (connection, caches, call) ends with a reload, so
   * nothing of it reaches the other one.
   */
  async switchAccount(userId: string) {
    const from = this.state.auth.getSession()?.userId;
    if (!from || from === userId) return;
    await this.#leaveAccount(from);
    await this.#openAccount(userId);
  }

  /**
   * Keep this account signed in and show the sign-in page for another
   */
  async addAccount() {
    const from = this.state.auth.getSession()?.userId;
    if (!this.state.auth.canAddAccount()) return;
    if (from) await this.#leaveAccount(from);
    this.state.auth.deactivate();
    await this.state.saveNow("auth");
    window.location.reload();
  }

  /**
   * Log out of an account signed in here that is not the open one: its
   * session ends on the server and everything it kept here goes
   */
  async logoutSavedAccount(userId: string) {
    if (userId === this.state.auth.getSession()?.userId) return this.logout();
    const saved = this.state.auth
      .getAccounts()
      .find((account) => account.session.userId === userId);
    if (!saved) return;
    await new API.API({
      baseURL: this.instance.apiUrl,
      authentication: { session: saved.session.token },
    })
      .post("/auth/session/logout")
      .catch(() => undefined);
    this.state.auth.forgetAccount(userId);
    await diskSet(accountDraftsKey(userId), null).catch(() => undefined);
    await diskSet(accountSettingsKey(userId), null).catch(() => undefined);
    void forgetOfflineData(userId);
    await this.state.saveNow("auth");
  }

  /**
   * Back from the sign-in page to an account already signed in here
   */
  async returnToAccount(userId: string) {
    await this.#openAccount(userId);
  }

  /**
   * Put away what belongs to the open account: unsent settings go to the
   * server, its drafts are kept for it, its push subscription ends (no
   * notifications for an account that is not open) and its caches go
   */
  async #leaveAccount(userId: string) {
    const client = this.lifecycle.client;
    await this.state.sync.save(client).catch(() => undefined);
    await killServiceWorkerSubscription(client).catch(() => undefined);
    await diskSet(
      accountDraftsKey(userId),
      JSON.parse(JSON.stringify(this.state.get("draft"))),
    );
    forgetCreators();
    forgetRecentPlaces();
    forgetStoredEphemeral(ephemeralStorage());
    this.state.draft.forgetAccount();
    // synced settings hold this account's servers, folders and choices:
    // kept for it, and never shown to or sent for the next account
    await diskSet(accountSettingsKey(userId), this.state.sync.exportAccount());
    this.state.sync.resetForNextAccount();
    await Promise.all(
      [...SYNCED_KEYS, "sync" as const].map((key) => this.state.saveNow(key)),
    );
  }

  /**
   * Make a saved account the open one, with its own drafts, and reload
   */
  async #openAccount(userId: string) {
    if (!this.state.auth.activate(userId)) return;
    const settings = await diskGet<AccountSettings>(
      accountSettingsKey(userId),
    ).catch(() => null);
    if (settings) {
      this.state.sync.importAccount(settings);
      await diskSet(accountSettingsKey(userId), null);
    }
    const drafts = await diskGet(accountDraftsKey(userId)).catch(() => null);
    if (drafts) {
      this.state.set(
        "draft",
        this.state.draft.clean(drafts as Parameters<Draft["clean"]>[0]),
      );
      await diskSet(accountDraftsKey(userId), null);
    }
    await Promise.all(
      (["auth", "draft", "sync", ...SYNCED_KEYS] as const).map((key) =>
        this.state.saveNow(key),
      ),
    );
    window.location.reload();
  }

  dispose() {
    this.lifecycle.destroy();
    this.lifecycle.transition({
      type: TransitionType.DisposeOnly,
    });
  }
}
