/**
 * The plain page of one Discover server, put in front of the app so search
 * engines and people without JavaScript read it at once (the Discover app
 * removes it when it starts). Only what the server's Discover card says:
 * name, icon, description, tags, a rough member count, language. Nothing
 * from inside the server, no messages, no member names. Pure functions.
 */

import { roughCount } from "./head.mjs";
import { plainDescription } from "./plainText.mjs";

/** The page's words, in the website's seven languages */
export const SERVER_WORDS = {
  en: {
    community: "A community on Zrzur",
    members: {
      one: (n) => `About ${n} member`,
      other: (n) => `About ${n} members`,
    },
    language: "Language",
    tags: "Tags",
    join: "Join on Zrzur",
    report: "Report this page",
    discover: "Zrzur Discover",
  },
  ar: {
    community: "مجتمع على زرزور",
    members: {
      one: () => "نحو عضو واحد",
      two: () => "نحو عضوين",
      few: (n) => `نحو ${n} أعضاء`,
      many: (n) => `نحو ${n} عضوًا`,
      other: (n) => `نحو ${n} عضو`,
    },
    language: "اللغة",
    tags: "الوسوم",
    join: "انضم على زرزور",
    report: "أبلغ عن هذه الصفحة",
    discover: "اكتشف زرزور",
  },
  de: {
    community: "Eine Community auf Zrzur",
    members: {
      one: (n) => `Etwa ${n} Mitglied`,
      other: (n) => `Etwa ${n} Mitglieder`,
    },
    language: "Sprache",
    tags: "Schlagwörter",
    join: "Auf Zrzur beitreten",
    report: "Diese Seite melden",
    discover: "Zrzur Entdecken",
  },
  fr: {
    community: "Une communauté sur Zrzur",
    members: {
      one: (n) => `Environ ${n} membre`,
      other: (n) => `Environ ${n} membres`,
    },
    language: "Langue",
    tags: "Étiquettes",
    join: "Rejoindre sur Zrzur",
    report: "Signaler cette page",
    discover: "Zrzur Découvrir",
  },
  es: {
    community: "Una comunidad en Zrzur",
    members: {
      one: (n) => `Unos ${n} miembro`,
      other: (n) => `Unos ${n} miembros`,
    },
    language: "Idioma",
    tags: "Etiquetas",
    join: "Unirse en Zrzur",
    report: "Denunciar esta página",
    discover: "Zrzur Descubrir",
  },
  ru: {
    community: "Сообщество в Zrzur",
    members: {
      one: (n) => `Около ${n} участника`,
      other: (n) => `Около ${n} участников`,
    },
    language: "Язык",
    tags: "Теги",
    join: "Присоединиться в Zrzur",
    report: "Пожаловаться на эту страницу",
    discover: "Zrzur Обзор",
  },
  "zh-Hans": {
    community: "Zrzur 上的社区",
    members: { other: (n) => `约 ${n} 名成员` },
    language: "语言",
    tags: "标签",
    join: "在 Zrzur 加入",
    report: "举报此页面",
    discover: "Zrzur 发现",
  },
};

/** "About 120 members" in the page's language, with its plural form */
export function membersLine(words, lang, n) {
  let form = "other";
  try {
    form = new Intl.PluralRules(lang).select(n);
  } catch {
    // an unknown language keeps "other"
  }
  return (words.members[form] ?? words.members.other)(n);
}

/** Where the public report form lives for a display language (as the app's siteLanguages) */
function reportPrefix(lang) {
  if (lang === "en") return "";
  if (lang === "zh-Hans") return "/zh";
  return `/${lang}`;
}

/** The public report form (DSA Art. 16), with this page filled in */
export function reportLink(website, lang, pageUrl) {
  const query = new URLSearchParams({
    kind: "DiscoverServer",
    location: pageUrl,
  });
  return `${website}${reportPrefix(lang)}/report?${query}`;
}

const escape = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** A language's own name in the page's language: "ar" → "العربية" */
export function languageName(code, lang) {
  try {
    return new Intl.DisplayNames([lang], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * The plain page.
 * @param input.data the server's Discover card
 * @param input.lang the page's display language
 * @param input.canonical this page's address
 * @param input.app the chat app's origin, for Join
 * @param input.media the media origin, for the icon
 * @param input.website the website's origin, for Report
 */
export function serverBlock({ data, lang, canonical, app, media, website }) {
  const words = SERVER_WORDS[lang] ?? SERVER_WORDS.en;
  const slug = encodeURIComponent(data.link ?? data._id);
  const about = plainDescription(data.description);
  // a tile with the icon as its background: an icon that is gone (the
  // page is cached for a while) leaves the plain tile, not a broken image
  const iconUrl = data.icon?._id
    ? `${media}/${encodeURIComponent(data.icon.tag ?? "icons")}/${encodeURIComponent(data.icon._id)}`
    : undefined;
  const icon = `<span class="icon" aria-hidden="true"${iconUrl ? ` style="${escape(`background-image:url("${iconUrl}")`)}"` : ""}></span>`;
  const facts = [
    membersLine(words, lang, Number(roughCount(data.member_count ?? 0))),
    data.language
      ? `${words.language}: ${languageName(data.language, lang)}`
      : "",
  ]
    .filter(Boolean)
    .map(escape)
    .join(" · ");
  const tags = (data.tags ?? []).length
    ? `<p>${escape(words.tags)}: ${data.tags.map((tag) => `<span>${escape(tag)}</span>`).join(" ")}</p>`
    : "";
  return `<div id="server-static"><header><a href="/?hl=${escape(lang)}">${escape(words.discover)}</a></header><main><article><div class="head">${icon}<div><h1><bdi>${escape(data.name)}</bdi></h1><p class="sub">${escape(words.community)}</p></div></div>${about ? `<p dir="auto">${escape(about)}</p>` : ""}<p class="sub">${facts}</p>${tags}<p><a class="join" href="${escape(`${app}/discover/${slug}?join=1`)}">${escape(words.join)}</a></p><p><a href="${escape(reportLink(website, lang, canonical))}" rel="nofollow">${escape(words.report)}</a></p></article></main></div>`;
}

const STYLE = `#server-static{position:fixed;inset:0;z-index:5;overflow:auto;background:#0d0e16;color:#d9dbe7;font:15px/1.6 "IBM Plex Sans","IBM Plex Sans Arabic",system-ui,sans-serif}
#server-static header{height:64px;display:flex;align-items:center;padding-inline:24px;border-bottom:1px solid #242638;font-size:18px;font-weight:700}
#server-static header a{color:#f4f5fa;text-decoration:none}
#server-static article{max-width:640px;margin-inline:auto;padding:32px 16px}
#server-static .head{display:flex;align-items:center;gap:16px;margin-block-end:16px}
#server-static .head>div{min-width:0}
#server-static .icon{flex:none;width:96px;height:96px;border-radius:24px;background:#242638 center/cover no-repeat}
#server-static h1{font-size:28px;line-height:1.25;margin:0 0 4px;color:#f4f5fa;overflow-wrap:anywhere}
#server-static p{margin:0 0 12px}
#server-static .sub{color:#a9adc4}
#server-static .head .sub{margin:0}
#server-static p span{display:inline-block;padding:0 8px;margin-inline-end:4px;margin-block-end:4px;border-radius:8px;background:#242638}
#server-static a{color:#64a9ff}
#server-static a:focus-visible{outline:2px solid #f03c78;outline-offset:2px;border-radius:4px}
#server-static a.join{display:inline-block;padding:10px 18px;border-radius:10px;background:#e0195f;color:#fff;text-decoration:none;font-weight:600}
#server-static a.join:hover{background:#c8155a}
#server-static a.join:active{background:#b0124f}
#server-static a.join:focus-visible{border-radius:10px}
@media (max-width:480px){#server-static header{padding-inline:16px}#server-static article{padding-block:24px}#server-static .icon{width:72px;height:72px;border-radius:18px}#server-static h1{font-size:24px}}`;

/** Put the plain page in front of the app's root */
export function injectServer(html, block) {
  // a function: `$` in the page's text must not be read as a pattern
  return html
    .replace(/<\/head>/i, () => `    <style>${STYLE}</style>\n  </head>`)
    .replace(/<div id="root">/i, () => `${block}\n  <div id="root">`);
}
