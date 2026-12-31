import "@revolt/ui/icons/icon.css";
import "@revolt/ui/zrzur-controls.css";
import "@revolt/ui/styles";
import "../src/index.css";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { lazy, Match, Suspense, Switch } from "solid-js";
import { render } from "solid-js/web";
import { importCatalog } from "@revolt/i18n/catalog";
import { DeviceContext } from "@revolt/common/Device";
import { LoadTheme } from "@revolt/ui/themes";
import { createSignal } from "solid-js";
await import("@revolt/ui");
const q = new URLSearchParams(location.search);
const lang = q.get("lang") ?? "en";
document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
i18n.load(lang, (await importCatalog(lang as never)) as never); i18n.activate(lang);
localStorage.setItem("zrzur:voice-card-size", q.get("size") ?? "small");
const Room = lazy(() => import("@revolt/ui/components/features/voice/callCard/LiveRoom").then((m) => ({ default: m.ActiveRoom })));
const Pip = lazy(() => import("./pip"));
const Parts = lazy(() => import("./parts"));
const [w] = createSignal(0); void w;
import { MemoryRouter, Route } from "@solidjs/router";
render(() => <MemoryRouter><Route path="*" component={() => <I18nProvider i18n={i18n}><LoadTheme /><DeviceContext><Suspense fallback="…"><Switch>
  <Match when={q.get("p") === "room"}><div style={{ height: "100%", padding: "8px", "box-sizing": "border-box" }}><Room /></div></Match>
  <Match when={q.get("p") === "pip"}><Pip /></Match>
  <Match when={q.get("p") === "parts"}><Parts /></Match>
</Switch></Suspense></DeviceContext></I18nProvider>} /></MemoryRouter>, document.getElementById("root")!);
