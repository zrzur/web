import { Navigator } from "@solidjs/router";
import { Accessor, createMemo, createSignal } from "solid-js";

import { CONFIGURATION } from "@revolt/common";
import {
  AppConfig,
  assertAllowedServiceUrl,
  assertConnectionHostAllowed,
  ZRZUR_OFFICIAL_HOSTS,
} from "@revolt/common/lib/env";
import { Client, UserLimits } from "@zrzur/sdk/solid";

import { activePlusLimits, myEntitlements } from "@revolt/client/billing";
import { installServerTagCapture } from "@revolt/client/serverTags";
import { installE2ee } from "@revolt/client/e2ee";
import { installTeamCapture } from "@revolt/client/teamTags";

import { DefaultHost } from ".";

/** The server's configuration, as `GET /` answers it */
export type RevoltConfig = NonNullable<Client["configuration"]>;

const R_RelPath = /^\/i\/[^/]+/;

export default class Instance {
  /** Undefined on default host */
  readonly host?: string;
  readonly origin: string;
  /** Zrzur's own web app (app.zrzur.com or beta.zrzur.com) */
  readonly isOfficial: boolean;
  readonly #nav;

  readonly apiUrl: string;
  readonly mediaUrl: string;
  readonly proxyUrl: string;
  readonly gifboxUrl: string;

  #cli;
  #setCli;
  #firstInit = true;
  readonly config;

  //Instead of these, use the reactive limits accessor below when possible
  readonly globalLimits;
  readonly baseLimits;

  /** Current enforced limits based on user type */
  readonly limits!: Accessor<UserLimits>;

  constructor(appCfg: AppConfig, cli: Client, host: string, nav: Navigator) {
    const apiCfg = cli.configuration!;
    const [getCli, setCli] = createSignal(cli);
    this.#cli = getCli;
    this.#setCli = setCli;

    // Endpoints — reject prohibited upstream destinations from discovery or API config
    assertAllowedServiceUrl(appCfg.api, "instance api");
    assertAllowedServiceUrl(apiCfg.features.autumn.url, "media (autumn)");
    assertAllowedServiceUrl(apiCfg.features.january.url, "proxy (january)");
    if (apiCfg.ws) assertAllowedServiceUrl(apiCfg.ws, "websocket");
    const livekitNodes = apiCfg.features.livekit?.nodes;
    if (livekitNodes) {
      for (const node of livekitNodes) {
        if (node.public_url) {
          assertAllowedServiceUrl(node.public_url, `livekit node ${node.name}`);
        }
      }
    }

    this.apiUrl = appCfg.api;
    this.mediaUrl = apiCfg.features.autumn.url;
    this.proxyUrl = apiCfg.features.january.url;
    // Gifbox: only when explicitly configured (no upstream gifbox.me fallback)
    this.gifboxUrl = CONFIGURATION.DEV_GIFBOX_URL || "";
    if (this.gifboxUrl) {
      assertAllowedServiceUrl(this.gifboxUrl, "gifbox");
    }

    //Features
    this.config = apiCfg;
    this.globalLimits = apiCfg.features.limits.global;
    this.baseLimits = apiCfg.features.limits.new_user;

    this.host = host || undefined;
    if (!host) host = DefaultHost;
    assertConnectionHostAllowed(host, "instance host");

    const hostUrl = new URL(`https://${host}`);
    this.origin = hostUrl.origin;
    this.isOfficial = ZRZUR_OFFICIAL_HOSTS.includes(host);
    this.#nav = nav;
  }

  /** Note: This is slightly risky- If you import with const braces, eg. `const { client } = useInstance()`,
   * it won't be reactive. `useClient()` is preferred to avoid ambiguity. */
  get client(): Client {
    return this.#cli();
  }

  /** Initialize reactive vars; must be called in reactive scope */
  _init() {
    //@ts-expect-error set readonly
    this.limits = createMemo(() => {
      const limits = this.client.limits ?? this.baseLimits;
      // the server's own numbers for you, when it sends them
      const mine = myEntitlements();
      if (mine) {
        return {
          ...limits,
          bots: mine.bots,
          message_length: mine.message_length,
          video_resolution: mine.video_resolution,
          file_upload_size_limits: {
            ...limits.file_upload_size_limits,
            attachments: Math.max(
              limits.file_upload_size_limits.attachments ?? 0,
              mine.attachments,
            ),
          },
        };
      }
      const plus = activePlusLimits();
      if (!plus) return limits;
      // Plus raises these; the server enforces the same numbers
      return {
        ...limits,
        bots: Math.max(limits.bots, plus.bots),
        message_length: Math.max(limits.message_length, plus.message_length),
        video_resolution: plus.video_resolution,
        file_upload_size_limits: {
          ...limits.file_upload_size_limits,
          attachments: Math.max(
            limits.file_upload_size_limits.attachments ?? 0,
            plus.attachments,
          ),
        },
      };
    });
  }

  /** Prepend a relative path with instance base URL
   * @param absPath Get path component relative to base
   * @param base Defaults to this instance's host
   */
  href(path: string, absPath?: boolean, base = this.host) {
    return (
      (absPath ? "" : this.origin) +
      (absPath && base ? `/i/${base}` : "") +
      path
    );
  }

  /** Convert path to relative form, stripping instance prefix (if any)
   * @param path Defaults to `location.pathname` (non-reactive,
   * try `useLocation().pathname` if you need reactivity)
   */
  static relPath = (path = location.pathname) =>
    path.replace(R_RelPath, "") || "/";

  /** Switch to a new instance and redirect the client */
  switchTo(host: string) {
    this.#nav(this.href(Instance.relPath(), true, host));
  }

  /** Create a new Stoat.js client, disposing the old one */
  newClient() {
    //Reuse initial client for first login only
    if (this.#firstInit) {
      this.#firstInit = false;
      return this.client;
    }

    // a retry timer of the old client's unread sync must not outlive it
    this.client.channelUnreads.cancelBackgroundSync();
    this.client.events.removeAllListeners();
    this.client.removeAllListeners();
    this.client.events.disconnect();

    this.#setCli(_newClient(this.apiUrl));
    return this.client;
  }
}

/**
 * A client for this server. `configuration`: the server's answer to `GET /`
 * when it was already asked for (earlyConfig.ts); without it the client asks.
 */
export function _newClient(apiUrl: string, configuration?: RevoltConfig) {
  assertAllowedServiceUrl(apiUrl, "client baseURL");

  const options = {
    baseURL: apiUrl,
    autoReconnect: false,
    // reconnects resume the session (Controller): the missed events only
    resume: true,
    syncUnreads: true,
    debug: import.meta.env.DEV,
    // large gateway frames (above all the first answer, Ready) come
    // compressed where the server allows it; otherwise text as before
    compression: true,
  };

  //Env overrides (already validated at CONFIGURATION load)
  const overrides = (config: RevoltConfig) => {
    if (apiUrl === CONFIGURATION.DEFAULT_API_URL) {
      if (CONFIGURATION.DEV_WS_URL) {
        assertAllowedServiceUrl(CONFIGURATION.DEV_WS_URL, "VITE_DEV_WS_URL");
        config.ws = CONFIGURATION.DEV_WS_URL;
      }
      if (CONFIGURATION.DEV_MEDIA_URL) {
        assertAllowedServiceUrl(
          CONFIGURATION.DEV_MEDIA_URL,
          "VITE_DEV_MEDIA_URL",
        );
        config.features.autumn.url = CONFIGURATION.DEV_MEDIA_URL;
      }
      if (CONFIGURATION.DEV_PROXY_URL) {
        assertAllowedServiceUrl(
          CONFIGURATION.DEV_PROXY_URL,
          "VITE_DEV_PROXY_URL",
        );
        config.features.january.url = CONFIGURATION.DEV_PROXY_URL;
      }
    }
  };

  if (configuration) {
    overrides(configuration);
    const client = new Client(options, configuration);
    // teams and server tags read fields the SDK does not keep (teamTags.ts,
    // serverTags.ts)
    installTeamCapture(client);
    installServerTagCapture(client);
    // encrypted direct messages and groups (0023)
    installE2ee(client);
    return client;
  }
  const cli = new Client(options);
  installTeamCapture(cli);
  installServerTagCapture(cli);
  installE2ee(cli);
  cli.initConfig(overrides);
  return cli;
}
