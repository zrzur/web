/**
 * The video page (proposal 0040): a video, live channel, clip, post or song
 * from a site that offers a player for other apps, opened in a tab, split
 * view or a part.
 *
 * Its address is `/video/<site>/<id>`, one of the app's own places, so tabs,
 * split view and the parts show it with nothing of their own. Only the sites
 * below and only ids of their own shape are accepted: the player's address
 * is built here, never taken from a link, so a saved or typed address can
 * never put another page in the frame. Every player host is also in the
 * page policy's frame-src (web/docker/csp.js, PLAYER_ORIGINS).
 *
 * Players were tried in the app on 2026-12-13; a site that offers no player
 * to other apps is in NO_PLAYER instead, so the person is told why rather
 * than shown a blank frame.
 */

/** How the player is laid out on the page */
export type VideoShape =
  /** 16:9, as large as the page allows */
  | "wide"
  /** 9:16 (TikTok, Shorts, Reels): the page's height, centred */
  | "tall"
  /** a player strip (songs, podcasts) */
  | "audio"
  /** a post with its video (X): a column */
  | "post";

export type VideoGroup = "video" | "live" | "short" | "audio";

type Site = {
  /** The name people know it by */
  name: string;
  /** The id this site uses, and nothing else */
  id: RegExp;
  shape: VideoShape;
  group: VideoGroup;
  /** The player's address. `parent`: this page's host (Twitch asks for it) */
  player: (id: string, play: boolean, parent: string) => string;
  /** The page on the site itself */
  page: (id: string) => string;
};

const q = encodeURIComponent;
const yes = (play: boolean) => (play ? "true" : "false");
const one = (play: boolean) => (play ? "1" : "0");
/** `a:b` ids (two names in one place of the address) */
const two = (id: string) => id.split(":") as [string, string];

const SITES = {
  youtube: {
    name: "YouTube",
    id: /^[\w-]{11}$/,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://www.youtube-nocookie.com/embed/${q(id)}?modestbranding=1&autoplay=${one(play)}&rel=0`,
    page: (id) => `https://www.youtube.com/watch?v=${q(id)}`,
  },
  "youtube-short": {
    name: "YouTube Shorts",
    id: /^[\w-]{11}$/,
    shape: "tall",
    group: "short",
    player: (id, play) =>
      `https://www.youtube-nocookie.com/embed/${q(id)}?modestbranding=1&autoplay=${one(play)}&rel=0&loop=1&playlist=${q(id)}`,
    page: (id) => `https://www.youtube.com/shorts/${q(id)}`,
  },
  twitch: {
    name: "Twitch",
    id: /^[A-Za-z0-9_]{3,25}$/,
    shape: "wide",
    group: "live",
    player: (id, play, parent) =>
      `https://player.twitch.tv/?channel=${q(id)}&parent=${q(parent)}&autoplay=${yes(play)}`,
    page: (id) => `https://www.twitch.tv/${q(id)}`,
  },
  "twitch-video": {
    name: "Twitch",
    id: /^\d{5,12}$/,
    shape: "wide",
    group: "live",
    player: (id, play, parent) =>
      `https://player.twitch.tv/?video=${q(id)}&parent=${q(parent)}&autoplay=${yes(play)}`,
    page: (id) => `https://www.twitch.tv/videos/${q(id)}`,
  },
  "twitch-clip": {
    name: "Twitch",
    id: /^[\w-]{6,100}$/,
    shape: "wide",
    group: "live",
    player: (id, play, parent) =>
      `https://clips.twitch.tv/embed?clip=${q(id)}&parent=${q(parent)}&autoplay=${yes(play)}`,
    page: (id) => `https://clips.twitch.tv/${q(id)}`,
  },
  kick: {
    name: "Kick",
    id: /^[A-Za-z0-9_-]{3,25}$/,
    shape: "wide",
    group: "live",
    player: (id, play) =>
      `https://player.kick.com/${q(id)}?autoplay=${yes(play)}`,
    page: (id) => `https://kick.com/${q(id)}`,
  },
  vimeo: {
    name: "Vimeo",
    // a private video carries its key: 123456:abcdef1234
    id: /^\d{4,12}(:[0-9a-f]{6,20})?$/,
    shape: "wide",
    group: "video",
    player: (id, play) => {
      const [video, key] = two(id);
      return `https://player.vimeo.com/video/${q(video)}?dnt=1&autoplay=${one(play)}${key ? `&h=${q(key)}` : ""}`;
    },
    page: (id) => `https://vimeo.com/${id.split(":").map(q).join("/")}`,
  },
  dailymotion: {
    name: "Dailymotion",
    id: /^x[a-z0-9]{4,12}$/i,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://www.dailymotion.com/embed/video/${q(id)}?autoplay=${one(play)}&queue-enable=false`,
    page: (id) => `https://www.dailymotion.com/video/${q(id)}`,
  },
  facebook: {
    name: "Facebook",
    id: /^\d{6,20}$/,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://www.facebook.com/plugins/video.php?href=${q(`https://www.facebook.com/watch/?v=${id}`)}&show_text=false&autoplay=${yes(play)}`,
    page: (id) => `https://www.facebook.com/watch/?v=${q(id)}`,
  },
  "facebook-reel": {
    name: "Facebook Reels",
    id: /^\d{6,20}$/,
    shape: "tall",
    group: "short",
    player: (id, play) =>
      `https://www.facebook.com/plugins/video.php?href=${q(`https://www.facebook.com/reel/${id}`)}&show_text=false&autoplay=${yes(play)}`,
    page: (id) => `https://www.facebook.com/reel/${q(id)}`,
  },
  instagram: {
    name: "Instagram",
    id: /^[\w-]{5,40}$/,
    shape: "tall",
    group: "short",
    player: (id) => `https://www.instagram.com/p/${q(id)}/embed/`,
    page: (id) => `https://www.instagram.com/p/${q(id)}/`,
  },
  tiktok: {
    name: "TikTok",
    id: /^\d{15,22}$/,
    shape: "tall",
    group: "short",
    player: (id, play) =>
      `https://www.tiktok.com/player/v1/${q(id)}?autoplay=${one(play)}&rel=0&description=1`,
    page: (id) => `https://www.tiktok.com/video/${q(id)}`,
  },
  snapchat: {
    name: "Snapchat",
    id: /^[\w-]{20,200}$/,
    shape: "tall",
    group: "short",
    player: (id) => `https://www.snapchat.com/spotlight/${q(id)}/embed`,
    page: (id) => `https://www.snapchat.com/spotlight/${q(id)}`,
  },
  douyin: {
    name: "Douyin",
    id: /^\d{15,22}$/,
    shape: "tall",
    group: "short",
    player: (id, play) =>
      `https://open.douyin.com/player/video?vid=${q(id)}&autoplay=${one(play)}`,
    page: (id) => `https://www.douyin.com/video/${q(id)}`,
  },
  x: {
    name: "X",
    // the first posts had short numbers (20)
    id: /^\d{1,25}$/,
    shape: "post",
    group: "video",
    player: (id) =>
      `https://platform.twitter.com/embed/Tweet.html?id=${q(id)}&dnt=true&theme=dark`,
    page: (id) => `https://x.com/i/status/${q(id)}`,
  },
  streamable: {
    name: "Streamable",
    id: /^[a-z0-9]{3,12}$/i,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://streamable.com/e/${q(id)}?autoplay=${one(play)}`,
    page: (id) => `https://streamable.com/${q(id)}`,
  },
  bilibili: {
    name: "Bilibili",
    id: /^(BV[0-9A-Za-z]{10}|av\d{1,12})$/,
    shape: "wide",
    group: "video",
    player: (id, play) => {
      const which = id.startsWith("av")
        ? `aid=${q(id.slice(2))}`
        : `bvid=${q(id)}`;
      return `https://player.bilibili.com/player.html?${which}&autoplay=${one(play)}&high_quality=1&danmaku=0`;
    },
    page: (id) => `https://www.bilibili.com/video/${q(id)}`,
  },
  youku: {
    name: "Youku",
    id: /^X[A-Za-z0-9=]{8,24}$/,
    shape: "wide",
    group: "video",
    player: (id) => `https://player.youku.com/embed/${q(id)}`,
    page: (id) => `https://v.youku.com/v_show/id_${q(id)}.html`,
  },
  tencent: {
    name: "Tencent Video",
    id: /^[a-z0-9]{11}$/,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://v.qq.com/txp/iframe/player.html?vid=${q(id)}&autoplay=${yes(play)}`,
    page: (id) => `https://v.qq.com/x/page/${q(id)}.html`,
  },
  niconico: {
    name: "Niconico",
    id: /^(sm|so|nm)\d{1,10}$/,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://embed.nicovideo.jp/watch/${q(id)}?autoplay=${one(play)}`,
    page: (id) => `https://www.nicovideo.jp/watch/${q(id)}`,
  },
  "naver-tv": {
    name: "Naver TV",
    id: /^\d{5,12}$/,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://tv.naver.com/embed/${q(id)}?autoPlay=${yes(play)}`,
    page: (id) => `https://tv.naver.com/v/${q(id)}`,
  },
  "chzzk-clip": {
    name: "CHZZK",
    id: /^[A-Za-z0-9]{6,20}$/,
    shape: "wide",
    group: "live",
    player: (id) => `https://chzzk.naver.com/embed/clip/${q(id)}`,
    page: (id) => `https://chzzk.naver.com/clips/${q(id)}`,
  },
  soop: {
    name: "SOOP",
    id: /^\d{5,12}$/,
    shape: "wide",
    group: "live",
    player: (id, play) =>
      `https://vod.sooplive.co.kr/player/${q(id)}/embed?autoPlay=${yes(play)}&showChat=false`,
    page: (id) => `https://vod.sooplive.co.kr/player/${q(id)}`,
  },
  ted: {
    name: "TED",
    id: /^[a-z0-9_]{3,150}$/,
    shape: "wide",
    group: "video",
    player: (id) => `https://embed.ted.com/talks/${q(id)}`,
    page: (id) => `https://www.ted.com/talks/${q(id)}`,
  },
  loom: {
    name: "Loom",
    id: /^[0-9a-f]{32}$/,
    shape: "wide",
    group: "video",
    player: (id, play) =>
      `https://www.loom.com/embed/${q(id)}?autoplay=${one(play)}`,
    page: (id) => `https://www.loom.com/share/${q(id)}`,
  },
  spotify: {
    name: "Spotify",
    id: /^(track|album|playlist|episode|show|artist):[A-Za-z0-9]{22}$/,
    shape: "audio",
    group: "audio",
    player: (id) => {
      const [kind, item] = two(id);
      return `https://open.spotify.com/embed/${kind}/${q(item)}`;
    },
    page: (id) => {
      const [kind, item] = two(id);
      return `https://open.spotify.com/${kind}/${q(item)}`;
    },
  },
  soundcloud: {
    name: "SoundCloud",
    // user:track, or user:sets:list for a playlist
    id: /^[\w-]{1,100}(:sets)?:[\w-]{1,200}$/,
    shape: "audio",
    group: "audio",
    player: (id, play) =>
      `https://w.soundcloud.com/player/?url=${q(`https://soundcloud.com/${id.split(":").join("/")}`)}&visual=true&auto_play=${yes(play)}`,
    page: (id) => `https://soundcloud.com/${id.split(":").map(q).join("/")}`,
  },
  deezer: {
    name: "Deezer",
    id: /^(track|album|playlist|episode|show):\d{1,15}$/,
    shape: "audio",
    group: "audio",
    player: (id) => {
      const [kind, item] = two(id);
      return `https://widget.deezer.com/widget/dark/${kind}/${q(item)}`;
    },
    page: (id) => {
      const [kind, item] = two(id);
      return `https://www.deezer.com/${kind}/${q(item)}`;
    },
  },
} satisfies Record<string, Site>;

export type VideoSite = keyof typeof SITES;
export type Video = { site: VideoSite; id: string };

const site = (video: Video): Site => SITES[video.site];

/** Every site, in the order the video page lists them */
export const VIDEO_SITES = Object.keys(SITES) as VideoSite[];

/** A video only if its site is known and its id has that site's shape */
export function cleanVideo(name: string, id: string): Video | undefined {
  if (!Object.hasOwn(SITES, name)) return undefined;
  const known = name as VideoSite;
  return SITES[known].id.test(id) ? { site: known, id } : undefined;
}

/** The app address of a video */
export const videoPath = (video: Video) => `/video/${video.site}/${video.id}`;

/** The video an app address stands for */
export function videoFromPath(path: string): Video | undefined {
  const m = /^\/video\/([a-z-]+)\/([^/]+)\/?$/.exec(path);
  if (!m) return undefined;
  let id: string;
  try {
    id = decodeURIComponent(m[2]);
  } catch {
    return undefined;
  }
  return cleanVideo(m[1], id);
}

/** The site's name, as people know it */
export const videoSiteName = (video: Video) => site(video).name;

/** How the player is laid out */
export const videoShape = (video: Video) => site(video).shape;

/** The page on the site itself (to open it in the browser) */
export const videoOnSite = (video: Video) => site(video).page(video.id);

/**
 * The player's address. `host` is this page's host name (Twitch shows its
 * player only on the hosts named in `parent`). `play`: start at once (the
 * person just asked for it); otherwise it waits for a press on play.
 */
export function videoPlayer(video: Video, host: string, play = false): string {
  return site(video).player(video.id, play, host || "localhost");
}

/** The names of the sites in each group, once each, for the video page */
export function videoSitesByGroup(): Record<VideoGroup, string[]> {
  const groups: Record<VideoGroup, string[]> = {
    video: [],
    live: [],
    short: [],
    audio: [],
  };
  const seen = new Set<string>();
  for (const key of VIDEO_SITES) {
    const { name, group } = SITES[key];
    if (seen.has(name)) continue;
    seen.add(name);
    groups[group].push(name);
  }
  return groups;
}

/** Twitch names that are pages of the site, not channels */
const TWITCH_PAGES = new Set([
  "directory",
  "downloads",
  "settings",
  "search",
  "videos",
  "p",
  "jobs",
  "turbo",
  "subscriptions",
  "wallet",
  "inventory",
  "drops",
]);

/** Kick names that are pages of the site, not channels */
const KICK_PAGES = new Set([
  "browse",
  "categories",
  "following",
  "search",
  "settings",
  "dashboard",
  "terms-of-service",
  "privacy-policy",
]);

/**
 * Sites that offer no player to other apps (paid films and series, mostly
 * with copy protection, and live sites without one). The video page says so
 * instead of "not a video link".
 */
const NO_PLAYER: Record<string, string> = {
  "netflix.com": "Netflix",
  "shahid.mbc.net": "Shahid",
  "osnplus.com": "OSN+",
  "starzplay.com": "STARZPLAY",
  "watchit.com": "WATCH IT",
  "tod.tv": "TOD",
  "weyyak.com": "Weyyak",
  "anghami.com": "Anghami",
  "primevideo.com": "Prime Video",
  "disneyplus.com": "Disney+",
  "max.com": "Max",
  "hulu.com": "Hulu",
  "tv.apple.com": "Apple TV+",
  "crunchyroll.com": "Crunchyroll",
  "iq.com": "iQIYI",
  "iqiyi.com": "iQIYI",
  "wetv.vip": "WeTV",
  "viu.com": "Viu",
  "mgtv.com": "Mango TV",
  "tving.com": "TVING",
  "wavve.com": "Wavve",
  "coupangplay.com": "Coupang Play",
  "abema.tv": "ABEMA",
  "huya.com": "Huya",
  "douyu.com": "Douyu",
  "live.bilibili.com": "Bilibili Live",
  "chzzk.naver.com": "CHZZK",
  "play.sooplive.co.kr": "SOOP",
  "music.apple.com": "Apple Music",
};

/** Short links hide the video's id until they are opened */
const SHORT_LINKS = new Set([
  "vm.tiktok.com",
  "vt.tiktok.com",
  "v.douyin.com",
  "b23.tv",
  "fb.watch",
  "on.soundcloud.com",
  "spotify.link",
  "dai.ly",
  "t.co",
  "naver.me",
]);

export type LinkVerdict =
  | { kind: "video"; video: Video }
  /** a site that does not let other apps play its videos */
  | { kind: "no-player"; name: string }
  /** a short link: open it, then paste the full address */
  | { kind: "short" }
  | { kind: "unknown" };

/** A link someone pasted: the video in it, or why there is none */
export function readVideoLink(link: string): LinkVerdict {
  const video = videoFromLink(link);
  if (video) return { kind: "video", video };
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return { kind: "unknown" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return { kind: "unknown" };
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (SHORT_LINKS.has(host)) return { kind: "short" };
  for (const [domain, name] of Object.entries(NO_PLAYER))
    if (host === domain || host.endsWith(`.${domain}`))
      return { kind: "no-player", name };
  return { kind: "unknown" };
}

/** A link someone pasted (or a message's link): the video in it */
export function videoFromLink(link: string): Video | undefined {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  const host = url.hostname
    .toLowerCase()
    .replace(/^(www|m|music|mobile)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const param = (name: string) => url.searchParams.get(name) ?? "";
  const at = (n: number) => parts[n] ?? "";

  switch (host) {
    case "youtube.com":
    case "youtube-nocookie.com":
      if (at(0) === "watch") return cleanVideo("youtube", param("v"));
      if (at(0) === "shorts") return cleanVideo("youtube-short", at(1));
      if (["live", "embed", "v"].includes(at(0)))
        return cleanVideo("youtube", at(1));
      return undefined;
    case "youtu.be":
      return cleanVideo("youtube", at(0));

    case "clips.twitch.tv":
      return cleanVideo(
        "twitch-clip",
        at(0) === "embed" ? param("clip") : at(0),
      );
    case "twitch.tv":
      if (at(0) === "videos") return cleanVideo("twitch-video", at(1));
      if (at(1) === "clip") return cleanVideo("twitch-clip", at(2));
      if (parts.length === 1 && !TWITCH_PAGES.has(at(0).toLowerCase()))
        return cleanVideo("twitch", at(0));
      return undefined;
    case "player.twitch.tv":
      if (param("video"))
        return cleanVideo("twitch-video", param("video").replace(/^v/, ""));
      if (param("clip")) return cleanVideo("twitch-clip", param("clip"));
      return cleanVideo("twitch", param("channel"));

    case "kick.com":
      if (parts.length === 1 && !KICK_PAGES.has(at(0).toLowerCase()))
        return cleanVideo("kick", at(0));
      return undefined;
    case "player.kick.com":
      return cleanVideo("kick", at(0));

    case "vimeo.com": {
      // vimeo.com/123, /123/abcdef (private), /channels/x/123
      const n = parts.findIndex((part) => /^\d{4,12}$/.test(part));
      if (n < 0) return undefined;
      const key = /^[0-9a-f]{6,20}$/.test(at(n + 1)) ? `:${at(n + 1)}` : "";
      return cleanVideo("vimeo", at(n) + key);
    }
    case "player.vimeo.com": {
      if (at(0) !== "video") return undefined;
      const key = param("h");
      return cleanVideo("vimeo", key ? `${at(1)}:${key}` : at(1));
    }

    case "dailymotion.com":
      if (at(0) === "video")
        return cleanVideo("dailymotion", at(1).split("_")[0]);
      if (at(0) === "embed" && at(1) === "video")
        return cleanVideo("dailymotion", at(2));
      return undefined;
    case "geo.dailymotion.com":
      return cleanVideo("dailymotion", param("video"));

    case "facebook.com":
    case "web.facebook.com": {
      if (at(0) === "reel") return cleanVideo("facebook-reel", at(1));
      if (at(0) === "watch") return cleanVideo("facebook", param("v"));
      if (at(0) === "plugins") {
        const inner = param("href");
        return inner && !inner.includes("/plugins/")
          ? videoFromLink(inner)
          : undefined;
      }
      // /<page>/videos/<id>, /<page>/videos/<title>/<id>, /videos/<id>
      const n = parts.indexOf("videos");
      if (n < 0) return undefined;
      const id = parts.slice(n + 1).find((part) => /^\d{6,20}$/.test(part));
      return id ? cleanVideo("facebook", id) : undefined;
    }

    case "instagram.com": {
      // /p/<id>, /reel/<id>, /reels/<id>, /tv/<id>, /<user>/reel/<id>
      const n = parts.findIndex((part) =>
        ["p", "reel", "reels", "tv"].includes(part),
      );
      return n < 0 ? undefined : cleanVideo("instagram", at(n + 1));
    }

    case "tiktok.com": {
      // /@user/video/<id>, /embed/v2/<id>, /player/v1/<id>, /v/<id>.html
      if (at(0) === "embed")
        return cleanVideo("tiktok", at(1) === "v2" ? at(2) : at(1));
      if (at(0) === "player") return cleanVideo("tiktok", at(2));
      if (at(0) === "v")
        return cleanVideo("tiktok", at(1).replace(/\.html$/, ""));
      const n = parts.findIndex((part) => part === "video" || part === "photo");
      return n < 0 ? undefined : cleanVideo("tiktok", at(n + 1));
    }

    case "snapchat.com": {
      const n = parts.indexOf("spotlight");
      return n < 0 ? undefined : cleanVideo("snapchat", at(n + 1));
    }

    case "x.com":
    case "twitter.com":
    case "fxtwitter.com":
    case "vxtwitter.com":
    case "fixupx.com": {
      const n = parts.indexOf("status");
      return n < 0 ? undefined : cleanVideo("x", at(n + 1));
    }
    case "platform.twitter.com":
      return cleanVideo("x", param("id"));

    case "streamable.com":
      return cleanVideo(
        "streamable",
        at(0) === "e" || at(0) === "o" ? at(1) : at(0),
      );

    case "bilibili.com":
      return at(0) === "video" ? cleanVideo("bilibili", at(1)) : undefined;
    case "player.bilibili.com":
      if (param("bvid")) return cleanVideo("bilibili", param("bvid"));
      return param("aid")
        ? cleanVideo("bilibili", `av${param("aid")}`)
        : undefined;

    case "v.youku.com": {
      const m = /^id_(.+?)(\.html)?$/.exec(at(1));
      return at(0) === "v_show" && m ? cleanVideo("youku", m[1]) : undefined;
    }
    case "player.youku.com":
      return at(0) === "embed" ? cleanVideo("youku", at(1)) : undefined;

    case "v.qq.com": {
      if (param("vid")) return cleanVideo("tencent", param("vid"));
      // /x/cover/<cover>/<vid>.html, /x/page/<vid>.html
      const last = at(parts.length - 1).replace(/\.html$/, "");
      return at(0) === "x" && (at(1) === "page" || parts.length === 4)
        ? cleanVideo("tencent", last)
        : undefined;
    }

    case "douyin.com":
    case "iesdouyin.com": {
      const n = parts.indexOf("video");
      if (n >= 0) return cleanVideo("douyin", at(n + 1));
      return param("modal_id")
        ? cleanVideo("douyin", param("modal_id"))
        : undefined;
    }
    case "open.douyin.com":
      return cleanVideo("douyin", param("vid"));

    case "nicovideo.jp":
    case "sp.nicovideo.jp":
    case "embed.nicovideo.jp":
      return at(0) === "watch" ? cleanVideo("niconico", at(1)) : undefined;
    case "nico.ms":
      return cleanVideo("niconico", at(0));

    case "tv.naver.com":
      return ["v", "h", "embed"].includes(at(0))
        ? cleanVideo("naver-tv", at(1))
        : undefined;

    case "chzzk.naver.com":
      if (at(0) === "clips") return cleanVideo("chzzk-clip", at(1));
      if (at(0) === "embed" && at(1) === "clip")
        return cleanVideo("chzzk-clip", at(2));
      return undefined;

    case "vod.sooplive.co.kr":
    case "vod.afreecatv.com":
      return at(0) === "player" ? cleanVideo("soop", at(1)) : undefined;

    case "ted.com":
    case "embed.ted.com":
      return at(0) === "talks" ? cleanVideo("ted", at(1)) : undefined;

    case "loom.com":
      return at(0) === "share" || at(0) === "embed"
        ? cleanVideo("loom", at(1))
        : undefined;

    case "open.spotify.com": {
      // /track/<id>, /intl-ar/track/<id>, /embed/track/<id>
      const rest = parts.filter(
        (part) => part !== "embed" && !part.startsWith("intl-"),
      );
      return cleanVideo("spotify", `${rest[0] ?? ""}:${rest[1] ?? ""}`);
    }

    case "soundcloud.com":
      if (parts.length === 2)
        return cleanVideo("soundcloud", `${at(0)}:${at(1)}`);
      if (parts.length === 3 && at(1) === "sets")
        return cleanVideo("soundcloud", `${at(0)}:sets:${at(2)}`);
      return undefined;
    case "w.soundcloud.com": {
      const inner = param("url");
      return inner && !inner.includes("w.soundcloud.com")
        ? videoFromLink(inner)
        : undefined;
    }

    case "deezer.com": {
      // /track/<id>, /ar/track/<id>
      const rest = /^[a-z]{2}$/.test(at(0)) ? parts.slice(1) : parts;
      return cleanVideo("deezer", `${rest[0] ?? ""}:${rest[1] ?? ""}`);
    }
  }
  return undefined;
}

/**
 * A message's player as a video: the link service already read the link
 * (YouTube, Twitch), or the message's own link is one of the sites above
 */
export function videoFromEmbed(
  special: { type: string; id?: string; content_type?: string },
  link?: string,
): Video | undefined {
  if (special.type === "YouTube" && special.id)
    return (link && videoFromLink(link)) || cleanVideo("youtube", special.id);
  if (special.type === "Twitch" && special.id) {
    const kind = (special.content_type ?? "").toLowerCase();
    if (kind === "channel") return cleanVideo("twitch", special.id);
    if (kind === "video") return cleanVideo("twitch-video", special.id);
    if (kind === "clip") return cleanVideo("twitch-clip", special.id);
  }
  return link ? videoFromLink(link) : undefined;
}

/**
 * Videos asked for in this run: only these start playing by themselves. A
 * tab brought back after a restart, or a part on a video, waits for a press
 * on play, as a player in a message does.
 */
const started = new Set<string>();

/** The person just asked for this video (its page may play it at once) */
export function startVideo(path: string) {
  started.add(path);
}

/** Whether the video at this address was asked for in this run */
export const videoStarted = (path: string) => started.has(path);

/** The video page's address, with or without a video (`/video`) */
export const isVideoAddress = (path: string) => /^\/video(\/|$)/.test(path);
