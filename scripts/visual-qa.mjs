// Visual QA (§77): real screenshots of every screen at the spec widths, Hebrew and English, dark (and light for Today).
// Usage: npm run qa:screens  (needs `npm run api` on :8787 and the /form static build served on :3100; see .claude/skills/form-visual-qa)
// Chrome path: CHROME_PATH, else the default Windows/macOS/Linux location.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";

const out = process.argv[2] ?? "design/screenshots";
mkdirSync(out, { recursive: true });
const BASE = process.env.QA_BASE ?? "http://localhost:3100/form";
const API = "http://localhost:8787";
const screens = [
  ["today", "/"], ["train", "/train/"], ["session", "/train/session/?i=0"], ["log", "/log/"], ["progress", "/progress/"],
  ["coaches", "/coaches/"], ["chat", "/coaches/chat/?c=pace"], ["research", "/coaches/research/"], ["profile", "/profile/"],
  ["integrations", "/devices/"], ["notifications", "/notifications/"], ["grill", "/onboarding/"], ["login", "/login/"],
];
const widths = [375, 390, 393, 402, 430];
const train = await (await fetch(`${API}/view/train`, { headers: { "x-form-mode": "demo" } })).json();
const runId = (train.history.find((h) => h.sport === "run") ?? train.history[0])?.id;
screens.push(["activity", `/train/activity/?id=${runId}`], ["records", "/progress/records/"], ["weekly", "/coaches/weekly/"]);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? { win32: "C:/Program Files/Google/Chrome/Application/chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[process.platform] ?? "/usr/bin/google-chrome", headless: true });
const report = [];
for (const lang of ["he", "en"]) {
  await fetch(`${API}/locale`, { method: "POST", headers: { "content-type": "application/json", "x-form-mode": "demo" }, body: JSON.stringify({ locale: lang }) });
  for (const scheme of ["dark", "light"]) {
    for (const w of widths) {
      if (scheme === "light" && w !== 390) continue;
      const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme, locale: lang === "he" ? "he-IL" : "en-GB" });
      await ctx.addInitScript((l) => { localStorage.setItem("form_mode", "demo"); localStorage.setItem("form_locale", l); }, lang);
      const page = await ctx.newPage();
      for (const [name, path] of screens) {
        if (scheme === "light" && !["today", "log", "progress"].includes(name)) continue;
        if (w !== 390 && !["today", "train", "log", "progress", "coaches"].includes(name)) continue;
        await page.goto(BASE + path, { waitUntil: "networkidle" });
        await page.waitForTimeout(600);
        if (name === "integrations") await page.locator("button.li").first().click().catch(() => {});
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, dir: document.documentElement.dir }));
        const small = await page.evaluate(() => [...document.querySelectorAll("a,button,input,select")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32) && getComputedStyle(e).visibility !== "hidden"; }).map((e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30)));
        const file = `${lang}-${scheme}-${w}-${name}.png`;
        await page.screenshot({ path: `${out}/${file}`, fullPage: true });
        report.push({ file, overflowX: m.sw > m.iw, dir: m.dir, smallTargets: small });
      }
      await ctx.close();
    }
  }
}
await fetch(`${API}/locale`, { method: "POST", headers: { "content-type": "application/json", "x-form-mode": "demo" }, body: JSON.stringify({ locale: "he" }) });
await browser.close();
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
console.log(report.length, "screens; overflow:", report.filter((r) => r.overflowX).map((r) => r.file).join(", ") || "none");
console.log("small targets:", [...new Set(report.flatMap((r) => r.smallTargets))].slice(0, 30).join(" | ") || "none");
