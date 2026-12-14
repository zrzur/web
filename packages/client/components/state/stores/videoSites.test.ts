// Proposal 0040: every site of the video page, with the links people really
// paste, and the player each one gets (always on the site's own host).
import { describe, expect, it } from "vitest";

import {
  VIDEO_SITES,
  readVideoLink,
  videoFromLink,
  videoFromPath,
  videoOnSite,
  videoPath,
  videoPlayer,
  videoShape,
  videoSitesByGroup,
} from "./videoPlace";

const LINKS: [string, string, string][] = [
  // [link, site, id]
  [
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "youtube-short",
    "dQw4w9WgXcQ",
  ],
  ["https://player.twitch.tv/?channel=some_one&parent=x", "twitch", "some_one"],
  ["https://vimeo.com/76979871", "vimeo", "76979871"],
  ["https://vimeo.com/76979871/abcdef1234", "vimeo", "76979871:abcdef1234"],
  ["https://vimeo.com/channels/staffpicks/76979871", "vimeo", "76979871"],
  [
    "https://player.vimeo.com/video/76979871?h=abcdef1234",
    "vimeo",
    "76979871:abcdef1234",
  ],
  ["https://www.dailymotion.com/video/x8j7k2l", "dailymotion", "x8j7k2l"],
  [
    "https://www.dailymotion.com/video/x7tgad0_some-title",
    "dailymotion",
    "x7tgad0",
  ],
  [
    "https://www.facebook.com/watch/?v=1234567890123",
    "facebook",
    "1234567890123",
  ],
  [
    "https://www.facebook.com/somepage/videos/1234567890123/",
    "facebook",
    "1234567890123",
  ],
  [
    "https://www.facebook.com/somepage/videos/a-title/1234567890123",
    "facebook",
    "1234567890123",
  ],
  ["https://m.facebook.com/watch?v=1234567890123", "facebook", "1234567890123"],
  [
    "https://www.facebook.com/reel/1234567890123",
    "facebook-reel",
    "1234567890123",
  ],
  ["https://www.instagram.com/reel/C0y1R4Vt4hM/", "instagram", "C0y1R4Vt4hM"],
  [
    "https://www.instagram.com/p/C0y1R4Vt4hM/?igsh=abc",
    "instagram",
    "C0y1R4Vt4hM",
  ],
  [
    "https://www.instagram.com/someone/reel/C0y1R4Vt4hM/",
    "instagram",
    "C0y1R4Vt4hM",
  ],
  [
    "https://www.tiktok.com/@some.one/video/7231338487075638570?lang=ar",
    "tiktok",
    "7231338487075638570",
  ],
  [
    "https://www.tiktok.com/embed/v2/7231338487075638570",
    "tiktok",
    "7231338487075638570",
  ],
  [
    "https://m.tiktok.com/v/7231338487075638570.html",
    "tiktok",
    "7231338487075638570",
  ],
  [
    "https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYZnBqZGFx",
    "snapchat",
    "W7_EDlXWTBiXAEEniNoMPwAAYZnBqZGFx",
  ],
  [
    "https://www.snapchat.com/@someone/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYZnBqZGFx",
    "snapchat",
    "W7_EDlXWTBiXAEEniNoMPwAAYZnBqZGFx",
  ],
  [
    "https://x.com/someone/status/1790000000000000000",
    "x",
    "1790000000000000000",
  ],
  [
    "https://twitter.com/someone/status/1790000000000000000/video/1",
    "x",
    "1790000000000000000",
  ],
  [
    "https://mobile.twitter.com/someone/status/1790000000000000000",
    "x",
    "1790000000000000000",
  ],
  ["https://streamable.com/moo", "streamable", "moo"],
  [
    "https://www.bilibili.com/video/BV1GJ411x7h7/?spm_id_from=333",
    "bilibili",
    "BV1GJ411x7h7",
  ],
  ["https://m.bilibili.com/video/BV1GJ411x7h7", "bilibili", "BV1GJ411x7h7"],
  ["https://www.bilibili.com/video/av170001", "bilibili", "av170001"],
  [
    "https://v.youku.com/v_show/id_XNTk0MjU0MjcyMA==.html",
    "youku",
    "XNTk0MjU0MjcyMA==",
  ],
  [
    "https://v.qq.com/x/cover/mzc00200abc/x0041zv7n0n.html",
    "tencent",
    "x0041zv7n0n",
  ],
  ["https://v.qq.com/x/page/x0041zv7n0n.html", "tencent", "x0041zv7n0n"],
  [
    "https://www.douyin.com/video/7247059373012102456",
    "douyin",
    "7247059373012102456",
  ],
  [
    "https://www.douyin.com/discover?modal_id=7247059373012102456",
    "douyin",
    "7247059373012102456",
  ],
  ["https://www.nicovideo.jp/watch/sm9", "niconico", "sm9"],
  ["https://nico.ms/sm9", "niconico", "sm9"],
  ["https://tv.naver.com/v/39408329", "naver-tv", "39408329"],
  ["https://tv.naver.com/h/39408329", "naver-tv", "39408329"],
  ["https://chzzk.naver.com/clips/dmQyYVJMgn", "chzzk-clip", "dmQyYVJMgn"],
  ["https://vod.sooplive.co.kr/player/120934567", "soop", "120934567"],
  ["https://vod.afreecatv.com/player/120934567", "soop", "120934567"],
  [
    "https://www.ted.com/talks/ken_robinson_do_schools_kill_creativity",
    "ted",
    "ken_robinson_do_schools_kill_creativity",
  ],
  [
    "https://www.loom.com/share/0123456789abcdef0123456789abcdef",
    "loom",
    "0123456789abcdef0123456789abcdef",
  ],
  [
    "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
    "spotify",
    "track:4uLU6hMCjMI75M1A2tKUQC",
  ],
  [
    "https://open.spotify.com/intl-ar/episode/4uLU6hMCjMI75M1A2tKUQC?si=x",
    "spotify",
    "episode:4uLU6hMCjMI75M1A2tKUQC",
  ],
  [
    "https://soundcloud.com/forss/flickermood",
    "soundcloud",
    "forss:flickermood",
  ],
  [
    "https://soundcloud.com/forss/sets/soulhack",
    "soundcloud",
    "forss:sets:soulhack",
  ],
  ["https://www.deezer.com/ar/track/3135556", "deezer", "track:3135556"],
];

describe("every site's links", () => {
  it.each(LINKS)("%s", (link, site, id) => {
    const video = videoFromLink(link);
    expect(video).toEqual({ site, id });
    // through the app's own address and back
    expect(videoFromPath(videoPath(video!))).toEqual(video);
  });

  it("covers every site", () => {
    const tested = new Set([
      ...LINKS.map(([, site]) => site),
      "youtube",
      "twitch-video",
      "twitch-clip",
      "kick",
    ]);
    expect(VIDEO_SITES.filter((site) => !tested.has(site))).toEqual([]);
  });
});

describe("players", () => {
  it("are always on the site's own player host", () => {
    const hosts = new Set<string>();
    for (const [link] of LINKS) {
      const video = videoFromLink(link)!;
      const player = new URL(videoPlayer(video, "app.zrzur.com", true));
      expect(player.protocol).toBe("https:");
      hosts.add(player.host);
      // the site's own page is https too
      expect(new URL(videoOnSite(video)).protocol).toBe("https:");
    }
    // every host must be in the page policy (web/docker/csp.js)
    expect([...hosts].sort()).toEqual(
      [
        "chzzk.naver.com",
        "embed.nicovideo.jp",
        "embed.ted.com",
        "open.douyin.com",
        "open.spotify.com",
        "platform.twitter.com",
        "player.bilibili.com",
        "player.twitch.tv",
        "player.vimeo.com",
        "player.youku.com",
        "streamable.com",
        "tv.naver.com",
        "v.qq.com",
        "vod.sooplive.co.kr",
        "w.soundcloud.com",
        "widget.deezer.com",
        "www.dailymotion.com",
        "www.facebook.com",
        "www.instagram.com",
        "www.loom.com",
        "www.snapchat.com",
        "www.tiktok.com",
        "www.youtube-nocookie.com",
      ].sort(),
    );
  });

  it("keep a link inside a player's own link to its own site", () => {
    const fb = new URL(
      videoPlayer({ site: "facebook", id: "1234567890123" }, "x"),
    );
    expect(new URL(fb.searchParams.get("href")!).host).toBe("www.facebook.com");
    const sc = new URL(
      videoPlayer({ site: "soundcloud", id: "forss:flickermood" }, "x"),
    );
    expect(sc.searchParams.get("url")).toBe(
      "https://soundcloud.com/forss/flickermood",
    );
  });

  it("start by themselves only when asked", () => {
    const tiktok = { site: "tiktok" as const, id: "7231338487075638570" };
    expect(videoPlayer(tiktok, "x", false)).toContain("autoplay=0");
    expect(videoPlayer(tiktok, "x", true)).toContain("autoplay=1");
  });

  it("are tall for short videos and a strip for songs", () => {
    expect(videoShape({ site: "tiktok", id: "7231338487075638570" })).toBe(
      "tall",
    );
    expect(videoShape({ site: "youtube-short", id: "dQw4w9WgXcQ" })).toBe(
      "tall",
    );
    expect(
      videoShape({ site: "spotify", id: "track:4uLU6hMCjMI75M1A2tKUQC" }),
    ).toBe("audio");
    expect(videoShape({ site: "x", id: "20" })).toBe("post");
    expect(videoShape({ site: "bilibili", id: "BV1GJ411x7h7" })).toBe("wide");
  });
});

describe("links that are not one", () => {
  it("refuses look-alike hosts and odd addresses", () => {
    for (const link of [
      "https://vimeo.com.evil.example/76979871",
      "https://evil.example/www.tiktok.com/@a/video/7231338487075638570",
      "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fevil.example%2Fx",
      "https://w.soundcloud.com/player/?url=https%3A%2F%2Fevil.example%2Fa%2Fb",
      "https://open.spotify.com/track/short",
      "https://www.instagram.com/someone/",
      "https://kick.com/browse",
      "https://www.tiktok.com/@someone",
      "ftp://vimeo.com/76979871",
    ])
      expect(videoFromLink(link)).toBeUndefined();
  });

  it("refuses a path with a forbidden id even when the site is known", () => {
    expect(videoFromPath("/video/spotify/track:..%2F..%2Fx")).toBeUndefined();
    expect(videoFromPath("/video/soundcloud/a:b%2Fc")).toBeUndefined();
    expect(videoFromPath("/video/x/%E0%A4%A")).toBeUndefined();
  });

  it("says why when the site has no player or the link is a short one", () => {
    expect(readVideoLink("https://shahid.mbc.net/ar/player/x")).toEqual({
      kind: "no-player",
      name: "Shahid",
    });
    expect(readVideoLink("https://www.netflix.com/watch/123")).toEqual({
      kind: "no-player",
      name: "Netflix",
    });
    expect(readVideoLink("https://chzzk.naver.com/live/abc")).toEqual({
      kind: "no-player",
      name: "CHZZK",
    });
    expect(readVideoLink("https://vm.tiktok.com/ZMabc123/")).toEqual({
      kind: "short",
    });
    expect(readVideoLink("https://b23.tv/abc")).toEqual({ kind: "short" });
    expect(readVideoLink("https://example.com/")).toEqual({ kind: "unknown" });
    expect(readVideoLink("javascript:alert(1)")).toEqual({ kind: "unknown" });
    expect(readVideoLink("https://vimeo.com/76979871").kind).toBe("video");
  });
});

describe("the site list on the page", () => {
  it("names each site once, in its group", () => {
    const groups = videoSitesByGroup();
    const all = Object.values(groups).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(groups.live).toContain("Twitch");
    expect(groups.live).toContain("Kick");
    expect(groups.short).toContain("TikTok");
    expect(groups.audio).toContain("Spotify");
    expect(groups.video).toContain("YouTube");
  });
});
