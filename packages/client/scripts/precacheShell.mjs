/**
 * The service worker installs only the shell: the entry, the app it loads
 * (src/app.tsx; not the Discover and Designs sites), the screens every
 * signed-in person opens, and the files they import. Everything else
 * (languages, settings, Discover, Designs, voice, fonts) is cached the first
 * time it is used, see src/serviceWorker.ts.
 */
const SHELL_SCREENS =
  /\/src\/(app|Interface|interface\/(Home|ServerHome|channels\/ChannelPage))\.tsx$/;

/**
 * The polyfills: only browsers missing a feature fetch them (through the
 * gate, scripts/polyfillGate.mjs), and the service worker keeps them on
 * that first use like any other file
 */
const POLYFILLS = /(^|\/)polyfills-[^/]+\.js$/;

/** The most the shell may weigh: the service worker installs all of it */
// 26.1.0-beta.5: the merged release came to 2,016,360 bytes (+16 KB from eight new features,
// spread thin: no single import to make lazy). Raised for this test release only; bring it
// back under 2,000,000 in 26.1.1 (owner's decision, listed in the release report).
// 26.3.0 beta (2026-11-27): the shell measured 2,050,009 bytes after Discord-style formatting,
// built-in commands and @here; raised by 10 KB for this beta (owner's decision). The
// measurement leaves out src/Interface.tsx (a dynamic entry with no facade chunk, about
// 250 KB with its imports): counting it and setting the limit from the real size is open.
// 26.3.3 (2026-11-28): Zrzur Shield (message requests, the media cover, the blocked-link
// message, AutoMod's commonly flagged words) took it to 2,060,420 bytes in CI, spread thin
// over the SDK, the errors and the messages; raised by 10 KB (owner's decision).
// 2026-11-30 night release: the merged privacy, subscriptions and room work came to
// 2,070,009 bytes after moving the studio pick box and the settings-only billing helpers
// out of the shell; the rest is spread thin (billing state, the SDK). Raised by 5 KB under
// the owner's delegation for that night; listed in the morning report. The big shell
// files left to make lazy: icons/drawings.ts, emoji/flagAsset.ts, ui/countryFlags.ts.
// 26.3.4 image (2026-12-01): the Docker build of the same commit measured 2,075,038 bytes
// while CI's build passed under 2,075,000, so the image build counts a little more than
// CI does; raised by 5 KB so the release image builds. Same delegation; same files to
// make lazy as above.
// Call details and screen shares at the chosen quality (#98, 2026-12-01): CI
// measured 2,080,224; moving the share watch out of the shell (rtc/shareWatch.ts)
// saved 147, and the rest is the call's connection state, needed at start.
// Raised by 2 KB (the image build counts a little more than CI, see above).
// Verified bots' official server (#107, 2026-12-03): the image build measured
// 2,082,216: the words for the new errors (BotNotVerified, BotNotInServer,
// OfficialServerTaken, MfaRequired, sign-in limits) live in i18n/errors.tsx,
// which the shell needs. Raised by 1 KB so the release image builds (owner
// approved shipping it); the files to make lazy are still the ones above.
// Staff admin panel (#109-#111, 2026-12-03): CI measured 2,119,637. The panel's
// code loads only with /admin, but Panda puts every style in the one CSS file
// the shell installs: the panel adds 37.5 KB to it (11 KB compressed). Raised by
// 42 KB, room for the image build's few extra KB (owner's decision). To win it
// back: build the panel's styles into their own CSS file, loaded with /admin.
// Tickets (2026-12-04): CI measured 2,126,747. The ticket controls draw inside
// messages (the shell renders them) and their styles join the one CSS file.
// Raised by 10 KB, room for the image build too (owner authorized the release).
// 27.2 (2027-01-01): the channel page became a file of its own and is counted now, as meant
// from the start; 27.1.0 measured 1.67 MB without it. The real size was 2,710,047 bytes;
// the drawings of server tag badges (70 KB) load with the first badge now. The limit is
// set from the real size (owner's decision, K80). src/Interface.tsx is still left out.
const MAX_SHELL_BYTES = 2_690_000;

/** Output files of the shell, from a Rollup output bundle */
export function shellFiles(bundle) {
  const files = new Set();

  const add = (fileName) => {
    if (files.has(fileName)) return;
    files.add(fileName);
    const chunk = bundle[fileName];
    if (chunk?.type !== "chunk") return;
    chunk.imports.forEach(add);
    chunk.viteMetadata?.importedCss.forEach(add);
  };

  for (const chunk of Object.values(bundle)) {
    if (
      chunk.type === "chunk" &&
      !POLYFILLS.test(chunk.fileName) &&
      (chunk.isEntry || SHELL_SCREENS.test(chunk.facadeModuleId ?? ""))
    )
      add(chunk.fileName);
  }

  return files;
}

/** Remember the shell of this build and filter the precache list by it */
export function precacheShell() {
  let shell = new Set();
  return {
    plugin: {
      name: "zrzur-precache-shell",
      apply: "build",
      generateBundle(_options, bundle) {
        shell = shellFiles(bundle);
      },
    },
    manifestTransform: (entries) => {
      const manifest = entries.filter((entry) => shell.has(entry.url));
      const bytes = manifest.reduce((sum, entry) => sum + entry.size, 0);
      // ZRZUR_SHELL_LIST=1: print every shell file, to compare two builds
      if (process.env.ZRZUR_SHELL_LIST)
        for (const entry of manifest)
          console.log(`shell ${entry.size} ${entry.url}`);
      if (bytes > MAX_SHELL_BYTES) {
        // name the biggest files, so the fix starts in the right place
        const biggest = [...manifest]
          .sort((a, b) => b.size - a.size)
          .slice(0, 12)
          .map((entry) => `  ${entry.size.toLocaleString("en")}  ${entry.url}`)
          .join("\n");
        throw new Error(
          `precache shell is ${bytes.toLocaleString("en")} bytes, over ${MAX_SHELL_BYTES.toLocaleString("en")}: make a rarely used import lazy or leave a file out (scripts/precacheShell.mjs)\nbiggest shell files:\n${biggest}`,
        );
      }
      return { manifest, warnings: [] };
    },
  };
}
