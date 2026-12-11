import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// P7-17: a Discover server's public page is for search engines only when
// its owner switched it on. Synthetic servers only; the API is a stub.

const root = mkdtempSync(join(tmpdir(), "pp-server-"));
const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });
writeFileSync(
  join(dist, "index.html"),
  '<!doctype html><html lang="en"><head><title>Zrzur</title></head><body><div id="root"></div></body></html>',
);
process.env.DIST = dist;
process.env.SITE = "discover";
process.env.PUBLIC_ORIGIN = "https://discover.example.test";
process.env.API_URL = "http://api.example.test";
process.env.MEDIA_URL = "https://cdn.example.test";
process.env.APP_ORIGIN = "https://app.example.test";
process.env.WEBSITE_ORIGIN = "https://www.example.test";

/** Synthetic Discover cards, as GET /discover/servers answers */
const CARDS = {
  falcons: {
    _id: "01SYNTHETICFALCONS000000000",
    name: "Falcon Arena | ساحة الصقور",
    description: "**Tournaments** every Friday.",
    icon: { _id: "icon123", tag: "icons" },
    member_count: 1234,
    link: "falcons",
    tags: ["fps", "tournaments"],
    language: "ar",
    public_page: true,
    // never shown even if an API sent it
    owner: "01OWNERNEVERSHOWN0000000000",
  },
  quiet: {
    _id: "01SYNTHETICQUIET00000000000",
    name: "Quiet Study",
    member_count: 42,
    link: "quiet",
    tags: [],
  },
  sneaky: {
    _id: "01SYNTHETICSNEAKY0000000000",
    name: '<script>alert(1)</script>"',
    description: "<img src=x onerror=alert(1)>",
    member_count: 3,
    tags: ['<b>"x"</b>'],
    public_page: true,
  },
};

const calls = [];
globalThis.fetch = async (url) => {
  calls.push(String(url));
  const path = new URL(url).pathname;
  const json = (body, status = 200) => ({
    status,
    ok: status < 400,
    json: async () => body,
  });
  if (path === "/discover/servers") return json(Object.values(CARDS));
  const slug = decodeURIComponent(path.split("/").pop());
  const card = Object.values(CARDS).find(
    (item) => item._id === slug || item.link === slug,
  );
  return card ? json(card) : json(null, 404);
};

const { handle } = await import("../src/server.mjs");
const { pageMeta, headTags } = await import("../src/head.mjs");
const { SERVER_WORDS, membersLine, serverBlock, languageName, reportLink } =
  await import("../src/serverPage.mjs");

async function get(path) {
  const out = { status: 0, headers: {}, body: "" };
  await handle(
    { url: path, headers: {} },
    {
      writeHead(status, headers) {
        out.status = status;
        out.headers = headers;
      },
      end(body) {
        out.body = String(body ?? "");
      },
    },
  );
  return out;
}

test("an opted-in server is indexable, with its plain page in front", async () => {
  const page = await get("/falcons?hl=ar");
  assert.equal(page.status, 200);
  assert.equal(page.headers["X-Robots-Tag"], undefined);
  assert.doesNotMatch(page.body, /name="robots"/);
  assert.match(page.body, /<html lang="ar" dir="rtl">/);
  assert.match(
    page.body,
    /<link rel="canonical" href="https:\/\/discover\.example\.test\/falcons\?hl=ar">/,
  );
  for (const hl of ["ar", "en", "de", "fr", "es", "ru", "zh-Hans", "x-default"])
    assert.match(page.body, new RegExp(`hreflang="${hl}"`));
  assert.match(page.body, /application\/ld\+json/);
  // the plain page: name, Arabic words, rough count, language, join, report
  assert.match(page.body, /<div id="server-static">/);
  assert.match(page.body, /<h1><bdi>Falcon Arena \| ساحة الصقور<\/bdi><\/h1>/);
  assert.match(page.body, /نحو 1000 عضو/);
  assert.doesNotMatch(page.body, /1234/);
  assert.match(page.body, /العربية/);
  assert.match(
    page.body,
    /href="https:\/\/app\.example\.test\/discover\/falcons\?join=1"/,
  );
  assert.match(
    page.body,
    /https:\/\/www\.example\.test\/ar\/report\?kind=DiscoverServer&amp;location=/,
  );
  assert.match(page.body, /https:\/\/cdn\.example\.test\/icons\/icon123/);
  assert.match(page.body, /Tournaments every Friday/);
  assert.doesNotMatch(page.body, /01OWNERNEVERSHOWN/);
});

test("a server whose owner did not switch it on says noindex", async () => {
  const page = await get("/quiet");
  assert.equal(page.status, 200);
  assert.equal(page.headers["X-Robots-Tag"], "noindex");
  assert.match(page.body, /<meta name="robots" content="noindex">/);
  // still a plain page for a visitor who was sent the link
  assert.match(page.body, /<h1><bdi>Quiet Study<\/bdi><\/h1>/);
});

test("the sitemap lists only opted-in servers", async () => {
  const page = await get("/sitemap.xml");
  assert.equal(page.status, 200);
  assert.match(
    page.body,
    /<loc>https:\/\/discover\.example\.test\/falcons<\/loc>/,
  );
  assert.doesNotMatch(page.body, /\/quiet</);
  assert.match(page.body, /01SYNTHETICSNEAKY/);
  assert.match(
    page.body,
    /hreflang="ar" href="https:\/\/discover\.example\.test\/falcons\?hl=ar"/,
  );
});

test("names and texts from a card can't become markup", async () => {
  const page = await get("/01SYNTHETICSNEAKY0000000000");
  assert.doesNotMatch(page.body, /<script>alert/);
  assert.doesNotMatch(page.body, /<img src=x/);
  assert.doesNotMatch(page.body, /<b>"x"<\/b>/);
  assert.match(page.body, /&lt;script&gt;alert\(1\)&lt;\/script&gt;&quot;/);
});

test("an unknown server is a 404 page that says noindex", async () => {
  const page = await get("/no-such-server");
  assert.equal(page.status, 404);
  assert.match(page.body, /name="robots" content="noindex"/);
  assert.doesNotMatch(page.body, /server-static/);
});

test("pageMeta: noindex follows the owner's switch", () => {
  const meta = (data) =>
    pageMeta({
      site: "discover",
      origin: "https://d.test",
      path: "/x",
      route: { kind: "server", slug: "x" },
      data,
    });
  assert.equal(meta({ ...CARDS.quiet }).noindex, true);
  assert.equal(meta({ ...CARDS.quiet, public_page: false }).noindex, true);
  assert.equal(meta({ ...CARDS.falcons }).noindex, false);
  assert.match(headTags(meta({ ...CARDS.quiet })), /noindex/);
  assert.doesNotMatch(headTags(meta({ ...CARDS.falcons })), /noindex/);
  const ld = meta({ ...CARDS.falcons }).jsonLd;
  assert.equal(ld["@type"], "Organization");
  assert.equal(ld.keywords, "fps, tournaments");
  assert.equal(ld.interactionStatistic.userInteractionCount, 1000);
});

test("the page's words exist in all seven languages", () => {
  const keys = Object.keys(SERVER_WORDS.en).sort();
  assert.deepEqual(Object.keys(SERVER_WORDS).sort(), [
    "ar",
    "de",
    "en",
    "es",
    "fr",
    "ru",
    "zh-Hans",
  ]);
  for (const [lang, words] of Object.entries(SERVER_WORDS)) {
    assert.deepEqual(Object.keys(words).sort(), keys, lang);
    const block = serverBlock({
      data: CARDS.falcons,
      lang,
      canonical: "https://d.test/falcons",
      app: "https://a.test",
      media: "https://m.test",
      website: "https://w.test",
    });
    assert.match(block, new RegExp(words.join));
  }
  assert.equal(languageName("ar", "en"), "Arabic");
  assert.equal(languageName("de", "ar"), "الألمانية");
  assert.equal(
    reportLink("https://w.test", "zh-Hans", "https://d.test/x"),
    "https://w.test/zh/report?kind=DiscoverServer&location=https%3A%2F%2Fd.test%2Fx",
  );
});

test("only the API was asked, never another host", () => {
  assert.ok(calls.length > 0);
  for (const url of calls) assert.match(url, /^http:\/\/api\.example\.test\//);
});

test("the member count takes the language's plural form", () => {
  const line = (lang, n) => membersLine(SERVER_WORDS[lang], lang, n);
  assert.equal(line("en", 1), "About 1 member");
  assert.equal(line("en", 40), "About 40 members");
  assert.equal(line("ar", 1), "نحو عضو واحد");
  assert.equal(line("ar", 2), "نحو عضوين");
  assert.equal(line("ar", 3), "نحو 3 أعضاء");
  assert.equal(line("ar", 20), "نحو 20 عضوًا");
  assert.equal(line("ar", 100), "نحو 100 عضو");
  assert.equal(line("de", 1), "Etwa 1 Mitglied");
  assert.equal(line("fr", 1), "Environ 1 membre");
  assert.equal(line("ru", 21), "Около 21 участника");
  assert.equal(line("ru", 5), "Около 5 участников");
  assert.equal(line("zh-Hans", 3), "约 3 名成员");
});

test("the icon is a tile: the picture as its background, a plain tile without one", () => {
  const block = (data) =>
    serverBlock({
      data,
      lang: "en",
      canonical: "https://d.test/x",
      app: "https://a.test",
      media: "https://m.test",
      website: "https://w.test",
    });
  const withIcon = block({
    ...CARDS.falcons,
    icon: { _id: "ic0n", tag: "icons" },
  });
  assert.match(
    withIcon,
    /<span class="icon" aria-hidden="true" style="background-image:url\(&quot;https:\/\/m\.test\/icons\/ic0n&quot;\)"><\/span>/,
  );
  const without = block({ ...CARDS.falcons, icon: undefined });
  assert.match(without, /<span class="icon" aria-hidden="true"><\/span>/);
  assert.doesNotMatch(without, /<img/);
});
