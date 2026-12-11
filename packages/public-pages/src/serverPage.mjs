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
    members: (n) => `About ${n} members`,
    language: "Language",
    tags: "Tags",
    join: "Join on Zrzur",
    report: "Report this page",
    discover: "Zrzur Discover",
  },
  ar: {
    community: "مجتمع على زرزور",
    members: (n) => `نحو ${n} عضو`,
    language: "اللغة",
    tags: "الوسوم",
    join: "انضم على زرزور",
    report: "أبلغ عن هذه الصفحة",
    discover: "اكتشف زرزور",
  },
  de: {
    community: "Eine Community auf Zrzur",
    members: (n) => `Etwa ${n} Mitglieder`,
    language: "Sprache",
    tags: "Schlagwörter",
    join: "Auf Zrzur beitreten",
    report: "Diese Seite melden",
    discover: "Zrzur Entdecken",
  },
  fr: {
    community: "Une communauté sur Zrzur",
    members: (n) => `Environ ${n} membres`,
    language: "Langue",
    tags: "Étiquettes",
    join: "Rejoindre sur Zrzur",
    report: "Signaler cette page",
    discover: "Zrzur Découvrir",
  },
  es: {
    community: "Una comunidad en Zrzur",
    members: (n) => `Unos ${n} miembros`,
    language: "Idioma",
    tags: "Etiquetas",
    join: "Unirse en Zrzur",
    report: "Denunciar esta página",
    discover: "Zrzur Descubrir",
  },
  ru: {
    community: "Сообщество в Zrzur",
    members: (n) => `Около ${n} участников`,
    language: "Язык",
    tags: "Теги",
    join: "Присоединиться в Zrzur",
    report: "Пожаловаться на эту страницу",
    discover: "Zrzur Обзор",
  },
  "zh-Hans": {
    community: "Zrzur 上的社区",
    members: (n) => `约 ${n} 名成员`,
    language: "语言",
    tags: "标签",
    join: "在 Zrzur 加入",
    report: "举报此页面",
    discover: "Zrzur 发现",
  },
};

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
  const icon = data.icon?._id
    ? `<img src="${escape(`${media}/${encodeURIComponent(data.icon.tag ?? "icons")}/${encodeURIComponent(data.icon._id)}`)}" alt="" width="96" height="96">`
    : "";
  const facts = [
    `<li>${escape(words.members(roughCount(data.member_count ?? 0)))}</li>`,
    data.language
      ? `<li>${escape(words.language)}: ${escape(languageName(data.language, lang))}</li>`
      : "",
  ].join("");
  const tags = (data.tags ?? []).length
    ? `<p>${escape(words.tags)}: ${data.tags.map((tag) => `<span>${escape(tag)}</span>`).join(" ")}</p>`
    : "";
  return `<div id="server-static"><header><a href="/?hl=${escape(lang)}">${escape(words.discover)}</a></header><main><article>${icon}<h1 dir="auto">${escape(data.name)}</h1><p>${escape(words.community)}</p>${about ? `<p dir="auto">${escape(about)}</p>` : ""}<ul>${facts}</ul>${tags}<p><a class="join" href="${escape(`${app}/discover/${slug}?join=1`)}">${escape(words.join)}</a></p><p><a href="${escape(reportLink(website, lang, canonical))}" rel="nofollow">${escape(words.report)}</a></p></article></main></div>`;
}

const STYLE = `#server-static{position:fixed;inset:0;z-index:5;overflow:auto;background:#0d0e16;color:#d9dbe7;font:15px/1.6 "IBM Plex Sans","IBM Plex Sans Arabic",system-ui,sans-serif}
#server-static header{height:64px;display:flex;align-items:center;padding-inline:24px;border-bottom:1px solid #242638;font-size:18px;font-weight:700}
#server-static header a{color:#f4f5fa;text-decoration:none}
#server-static article{max-width:640px;margin-inline:auto;padding:32px 16px}
#server-static img{border-radius:24px;display:block;margin-block-end:16px}
#server-static h1{font-size:28px;line-height:1.25;margin:0 0 8px;color:#f4f5fa}
#server-static p,#server-static ul{margin:0 0 12px}
#server-static ul{padding-inline-start:20px}
#server-static span{display:inline-block;padding:0 8px;margin-inline-end:4px;border-radius:8px;background:#242638}
#server-static a{color:#7cb7ff}
#server-static a.join{display:inline-block;padding:10px 18px;border-radius:10px;background:#5865f2;color:#fff;text-decoration:none;font-weight:600}`;

/** Put the plain page in front of the app's root */
export function injectServer(html, block) {
  // a function: `$` in the page's text must not be read as a pattern
  return html
    .replace(/<\/head>/i, () => `    <style>${STYLE}</style>\n  </head>`)
    .replace(/<div id="root">/i, () => `${block}\n  <div id="root">`);
}
