import { describe, expect, it } from "vitest";

import {
  cleanVideo,
  isVideoAddress,
  videoFromEmbed,
  videoFromLink,
  videoFromPath,
  videoOnSite,
  videoPath,
  videoPlayer,
} from "./videoPlace";

describe("videoFromLink", () => {
  it("reads YouTube links of every common shape", () => {
    const id = "dQw4w9WgXcQ";
    for (const link of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&t=42`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}`,
      `https://www.youtube.com/live/${id}`,
      ` https://music.youtube.com/watch?v=${id} `,
    ])
      expect(videoFromLink(link)).toEqual({ site: "youtube", id });
  });

  it("reads Twitch channels, videos and clips", () => {
    expect(videoFromLink("https://www.twitch.tv/some_streamer")).toEqual({
      site: "twitch",
      id: "some_streamer",
    });
    expect(videoFromLink("https://www.twitch.tv/videos/123456789")).toEqual({
      site: "twitch-video",
      id: "123456789",
    });
    expect(
      videoFromLink("https://clips.twitch.tv/FunnyClipName-abc123"),
    ).toEqual({ site: "twitch-clip", id: "FunnyClipName-abc123" });
    expect(
      videoFromLink("https://www.twitch.tv/someone/clip/FunnyClip-xyz"),
    ).toEqual({ site: "twitch-clip", id: "FunnyClip-xyz" });
  });

  it("reads Kick channels", () => {
    expect(videoFromLink("https://kick.com/some-one")).toEqual({
      site: "kick",
      id: "some-one",
    });
  });

  it("refuses everything else", () => {
    for (const link of [
      "https://evil.example/watch?v=dQw4w9WgXcQ",
      "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
      "javascript:alert(1)",
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/@channel",
      "https://www.twitch.tv/directory",
      "https://www.twitch.tv/",
      "https://kick.com/a/b",
      "not a link",
      "",
    ])
      expect(videoFromLink(link)).toBeUndefined();
  });
});

describe("video addresses", () => {
  it("round-trips through the app address", () => {
    const video = { site: "youtube" as const, id: "dQw4w9WgXcQ" };
    expect(videoPath(video)).toBe("/video/youtube/dQw4w9WgXcQ");
    expect(videoFromPath(videoPath(video))).toEqual(video);
  });

  it("never accepts an id of the wrong shape from an address", () => {
    expect(videoFromPath("/video/youtube/..%2F..%2Fx")).toBeUndefined();
    expect(videoFromPath("/video/other/dQw4w9WgXcQ")).toBeUndefined();
    expect(videoFromPath("/video/twitch-video/abc")).toBeUndefined();
    expect(videoFromPath("/video/youtube")).toBeUndefined();
    expect(cleanVideo("constructor", "dQw4w9WgXcQ")).toBeUndefined();
  });

  it("builds the player only on the sites' own hosts", () => {
    const yt = videoPlayer({ site: "youtube", id: "dQw4w9WgXcQ" }, "x");
    expect(new URL(yt).host).toBe("www.youtube-nocookie.com");
    const tw = new URL(videoPlayer({ site: "twitch", id: "abc" }, "zrzur.com"));
    expect(tw.host).toBe("player.twitch.tv");
    expect(tw.searchParams.get("parent")).toBe("zrzur.com");
    expect(new URL(videoPlayer({ site: "kick", id: "abc" }, "x")).host).toBe(
      "player.kick.com",
    );
    expect(videoOnSite({ site: "twitch-video", id: "12345" })).toBe(
      "https://www.twitch.tv/videos/12345",
    );
  });
});

describe("videoFromEmbed", () => {
  it("takes YouTube and Twitch players from messages", () => {
    expect(videoFromEmbed({ type: "YouTube", id: "dQw4w9WgXcQ" })).toEqual({
      site: "youtube",
      id: "dQw4w9WgXcQ",
    });
    expect(
      videoFromEmbed({ type: "Twitch", id: "abc", content_type: "Channel" }),
    ).toEqual({ site: "twitch", id: "abc" });
    expect(videoFromEmbed({ type: "Spotify", id: "x" })).toBeUndefined();
    // a Shorts link keeps its tall player
    expect(
      videoFromEmbed(
        { type: "YouTube", id: "dQw4w9WgXcQ" },
        "https://youtube.com/shorts/dQw4w9WgXcQ",
      ),
    ).toEqual({ site: "youtube-short", id: "dQw4w9WgXcQ" });
    // any other message link of a known site
    expect(
      videoFromEmbed({ type: "None" }, "https://vimeo.com/76979871"),
    ).toEqual({ site: "vimeo", id: "76979871" });
  });
});

describe("isVideoAddress", () => {
  it("knows the video page, with or without a video", () => {
    expect(isVideoAddress("/video")).toBe(true);
    expect(isVideoAddress("/video/kick/maherco")).toBe(true);
    expect(isVideoAddress("/videos")).toBe(false);
    expect(isVideoAddress("/channel/video")).toBe(false);
  });
});
