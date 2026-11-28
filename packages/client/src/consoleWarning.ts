/**
 * A warning in the browser console, as Discord shows one: someone who opens
 * the developer tools because a stranger told them to paste something there
 * reads, in their language, that it is a scam that takes over the account
 * (self-XSS). Printed once when the app has loaded, in release builds only.
 */

type Words = {
  stop: string;
  lines: string[];
  more: string;
};

const WORDS: Record<string, Words> = {
  en: {
    stop: "Stop!",
    lines: [
      "This is a tool for developers.",
      "If someone told you to copy and paste something here, it is a scam: it gives them your Zrzur account.",
      "Never paste anything here that you do not fully understand, and close this window.",
    ],
    more: "How to keep your account safe:",
  },
  ar: {
    stop: "توقّف!",
    lines: [
      "هذه أداة مخصّصة للمطوّرين.",
      "إذا طلب منك أحد أن تنسخ شيئًا وتلصقه هنا فهذه عملية احتيال تمنحه حسابك في زرزور.",
      "لا تلصق هنا أي شيء لا تفهمه تمامًا، وأغلق هذه النافذة.",
    ],
    more: "كيف تحمي حسابك:",
  },
  de: {
    stop: "Stopp!",
    lines: [
      "Das ist ein Werkzeug für Entwickler.",
      "Wenn dir jemand gesagt hat, hier etwas einzufügen, ist das Betrug: Damit bekommt er dein Zrzur-Konto.",
      "Füge hier nichts ein, was du nicht genau verstehst, und schließe dieses Fenster.",
    ],
    more: "So schützt du dein Konto:",
  },
  es: {
    stop: "¡Alto!",
    lines: [
      "Esta es una herramienta para desarrolladores.",
      "Si alguien te dijo que copiaras y pegaras algo aquí, es una estafa: le da tu cuenta de Zrzur.",
      "Nunca pegues aquí nada que no entiendas del todo y cierra esta ventana.",
    ],
    more: "Cómo proteger tu cuenta:",
  },
  fr: {
    stop: "Stop !",
    lines: [
      "Cet outil est destiné aux développeurs.",
      "Si quelqu’un t’a dit de copier-coller quelque chose ici, c’est une arnaque : ça lui donne ton compte Zrzur.",
      "Ne colle jamais ici quelque chose que tu ne comprends pas entièrement, et ferme cette fenêtre.",
    ],
    more: "Comment protéger ton compte :",
  },
  ru: {
    stop: "Стоп!",
    lines: [
      "Это инструмент для разработчиков.",
      "Если кто-то попросил вас скопировать и вставить сюда что-то — это мошенничество: так он получит ваш аккаунт Zrzur.",
      "Никогда не вставляйте сюда то, чего не понимаете полностью, и закройте это окно.",
    ],
    more: "Как защитить свой аккаунт:",
  },
  "zh-Hans": {
    stop: "停下！",
    lines: [
      "这是给开发者使用的工具。",
      "如果有人让你把某段内容复制粘贴到这里，那是诈骗：这会让对方拿到你的 Zrzur 账号。",
      "不要在这里粘贴任何你不完全理解的内容，并关闭这个窗口。",
    ],
    more: "如何保护你的账号：",
  },
};

export const CONSOLE_WARNING_LINK = "https://zrzur.com/guide";

/** The warning's language: the app's, else the browser's, else English */
export function warningLanguage(
  page: string | undefined,
  browser: readonly string[] = [],
): string {
  for (const code of [page, ...browser]) {
    if (!code) continue;
    const lower = code.toLowerCase();
    if (lower.startsWith("zh")) return "zh-Hans";
    const base = lower.split("-")[0];
    if (WORDS[base]) return base;
  }
  return "en";
}

/** The console calls that print the warning (styled with %c) */
export function warningCalls(language: string): [string, ...string[]][] {
  const words = WORDS[language] ?? WORDS.en;
  const rtl = language === "ar";
  const body = `font-size: 16px; line-height: 1.5;${rtl ? " direction: rtl;" : ""}`;
  return [
    [
      `%c${words.stop}`,
      "color: #E0195F; font-size: 56px; font-weight: 800; -webkit-text-stroke: 1px #0D0E16; text-shadow: 2px 2px 0 #0D0E16;",
    ],
    ...words.lines.map(
      (line, index) =>
        [
          `%c${line}`,
          index === 1 ? `${body} font-weight: 700; color: #E0195F;` : body,
        ] as [string, string],
    ),
    [`%c${words.more} ${CONSOLE_WARNING_LINK}`, `${body} font-size: 14px;`],
  ];
}

/** Print the warning once (release builds; development keeps a quiet console) */
export function showConsoleWarning(
  target: Pick<Console, "log"> = console,
  language = warningLanguage(
    typeof document !== "undefined" ? document.documentElement.lang : undefined,
    typeof navigator !== "undefined" ? navigator.languages : [],
  ),
) {
  for (const call of warningCalls(language)) target.log(...call);
}
