import { createRequire } from "node:module";
const { chromium } = createRequire("E:/zrzur-work/web-like-app/node_modules/.pnpm/playwright@1.60.0/node_modules/playwright/")("playwright");
const out = "E:/zrzur-work/like-app-tools/pictures/"; const base = "http://127.0.0.1:14931/";
const all = [["room-2", "p=room&n=2", 1300, 800], ["room-5-share", "p=room&n=5&share", 1300, 800], ["room-focus-9", "p=room&n=9&share&focus=2", 1300, 850], ["room-focus-9-ar", "p=room&n=9&share&focus=2&lang=ar", 1300, 850], ["room-3-light", "p=room&n=3&theme=light", 1100, 700], ["room-phone", "p=room&n=3", 390, 780], ["pip", "p=pip&n=3", 700, 300], ["pip-medium", "p=pip&n=3&size=medium", 700, 300], ["pip-large", "p=pip&n=3&size=large", 700, 300], ["parts", "p=parts", 1200, 760], ["parts-ar", "p=parts&lang=ar", 1200, 760], ["parts-light", "p=parts&theme=light", 1200, 760], ["dialog", "p=parts&dialog", 1200, 760], ["dialog-light-ar", "p=parts&dialog&theme=light&lang=ar", 1200, 760]];
const pick = process.argv.slice(2);
let b; for (const channel of ["chrome", "msedge"]) try { b = await chromium.launch({ channel, headless: true }); break; } catch (e) { console.log(String(e).slice(0, 200)); }
for (const [name, query, width, height] of all.filter((a) => !pick.length || pick.includes(a[0]))) {
  const page = await b.newPage({ viewport: { width, height } }); const errs = [];
  page.on("pageerror", (e) => errs.push(String(e).slice(0, 300))); page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 300)));
  await page.goto(base + "?" + query, { timeout: 180000 }); await page.waitForFunction(() => { const t = document.getElementById("root").innerText.trim(); return document.getElementById("root").children.length && t !== "…"; }, null, { timeout: 25000 }).catch(() => errs.push("still loading")); await page.waitForTimeout(2500);
  await page.screenshot({ path: out + name + ".png" });
  if (name === "pip") { await page.mouse.click(120, 60, { button: "right" }); await page.waitForTimeout(800); await page.screenshot({ path: out + "pip-menu.png" }); }
  console.log(name, errs.slice(0, 4)); await page.close();
}
await b.close();
