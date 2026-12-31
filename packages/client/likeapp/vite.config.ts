import { lingui } from "@lingui/vite-plugin";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import babelMacrosPlugin from "vite-plugin-babel-macros";
import solid from "vite-plugin-solid";
import solidSvg from "vite-plugin-solid-svg";
import codegenPlugin from "../codegen.plugin";
const root = resolve(__dirname, "..");
const s = (f: string) => resolve(__dirname, "stub", f);
const exact = (find: string, f: string) => ({ find: new RegExp("^" + find + "$"), replacement: s(f) });
export default defineConfig({
  root: __dirname, configFile: false as never, cacheDir: "E:/zrzur-work/like-app-tools/vite-cache",
  css: { postcss: root },
  define: { __ZRZUR_BUILD__: "{}", __ZRZUR_PWA_SCOPE__: '"/"' },
  plugins: [codegenPlugin(), babelMacrosPlugin(), solid({ hot: false, babel: { plugins: ["@lingui/babel-plugin-lingui-macro"] } }), lingui(), solidSvg({ defaultAsComponent: false })],
  server: { fs: { strict: false }, hmr: false },
  optimizeDeps: { exclude: ["hast"] },
  resolve: { alias: [
    exact("@revolt/rtc", "rtc.tsx"), exact("@revolt/rtc/speaking", "rtc.tsx"), exact("@revolt/rtc/screenShare", "rtc.tsx"),
    exact("solid-livekit-components", "livekit.tsx"),
    exact("@revolt/client", "misc.tsx"), exact("@revolt/state", "misc.tsx"), exact("@revolt/modal", "misc.tsx"), exact("@revolt/instance", "misc.tsx"),
    exact("@revolt/markdown/users", "misc.tsx"), exact("@revolt/app", "misc.tsx"),
    { find: "@zrzur/sdk/solid", replacement: resolve(root, "../stoat.js/src/solid/index.ts") },
    { find: "@zrzur/sdk", replacement: resolve(root, "../stoat.js/src/index.ts") },
    { find: "styled-system", replacement: resolve(root, "styled-system") },
    ...readdirSync(resolve(root, "components")).map((f) => ({ find: `@revolt/${f}`, replacement: resolve(root, "components", f) })),
  ] },
});
