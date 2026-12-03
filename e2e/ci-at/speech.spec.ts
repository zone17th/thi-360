import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { ADMIN_URL, WEB_URL, loginAdmin } from "../tests/helpers/editor-qa";

const dir = path.dirname(fileURLToPath(import.meta.url));
const candidate = "6e93aefcd0fb1d491648455bfc1d8eb1b3190aba";
type Key = "Tab" | "ShiftTab" | "Enter" | "Escape" | "ArrowDown" | "Home" | "D" | "H" | "T" | "TableRight";
type Step = { key: Key; speech: string[]; focus: string };
const fold = (s: string) => s.normalize("NFC").toLocaleLowerCase();

async function input(page: Page, key: Key | "CopyLastSpeech"): Promise<string> {
  const title = await page.title();
  if (!title || ![new URL(WEB_URL).origin, new URL(ADMIN_URL).origin].includes(new URL(page.url()).origin)) throw Error("Unexpected test window");
  return execFileSync("python", ["-I", "-B", path.join(dir, "narrator-keys.py"), title, key], { encoding: "utf8", timeout: 12000 }).trim();
}

for (const locale of ["vi", "en"] as const) for (const app of ["learner", "admin"] as const) {
  test(`Narrator ${app} orders • ${locale}`, async ({ page, browser, context }) => {
    const version = process.env.UIBASE_NARRATOR_VERSION;
    if (!version || process.env.CANDIDATE !== candidate) throw Error("No pinned candidate or actual Narrator session");
    const url = app === "admin" ? ADMIN_URL : WEB_URL;
    const steps: Step[] = [];
    const note = { candidate, app, locale, runner: os.release(), runnerImage: process.env.ImageVersion,
      browser: browser.version(), narrator: version, source: "Microsoft Narrator: Copy last spoken phrase", result: "incomplete", steps };
    const vi = locale === "vi";
    const account = vi ? "Menu tài khoản" : "Account menu";
    const lang = vi ? "Chọn ngôn ngữ" : "Change language";
    let menuStage = "";
    let triggerId = "";
    let lastPhrase: { changed: boolean; matches: boolean; terms: string[] } | undefined;
    async function act(key: Key, label: string | RegExp) {
      if (menuStage) { menuStage = key + ":previous-phrase"; lastPhrase = undefined; }

      const previous = await input(page, "CopyLastSpeech");
      if (menuStage) menuStage = key + ":input";
      await input(page, key);
      if (menuStage) menuStage = key + ":read-phrase";
      await new Promise(resolve => setTimeout(resolve, 900));
      const matches = (phrase: string) => typeof label === "string" ? fold(phrase).includes(fold(label)) : label.test(phrase);
      let excerpts: string[] = [];
      await expect.poll(async () => {
        const phrase = await input(page, "CopyLastSpeech");
        const changed = phrase !== previous, matched = matches(phrase);
        if (menuStage) {
          const known = [account, "Hỗ trợ", "Support", "Đổi mật khẩu", "Change password", "Đăng xuất",
            "Log out", "Sign out", "menu item", "menu", "link", "expanded", "collapsed", "scan mode on", "scan mode off"];
          lastPhrase = { changed, matches: matched, terms: known.filter(term => fold(phrase).includes(fold(term))) };
        }
        excerpts = changed && matched ? [phrase] : [];
        return excerpts.length;
      }, { message: `No matching Narrator last-spoken phrase for ${key}`, timeout: 8000 }).toBeGreaterThan(0);
      steps.push({ key, speech: excerpts.slice(-3), focus: await page.evaluate(() => {
        const el = document.activeElement;
        return el?.getAttribute("aria-label") ?? el?.getAttribute("role") ?? el?.tagName ?? "";
      }) });
    }
    try {
      if (app === "admin") await loginAdmin(context, locale);
      else {
        const response = await context.request.post(WEB_URL + "/api/v1/auth/login", {
          headers: { origin: WEB_URL }, data: { identifier: "student01", password: process.env.THI360_DEV_PASSWORD ?? "Thi360@dev" },
        });
        expect(response.status()).toBe(200);
      }
      await context.addCookies([{ name: "thi360_locale", value: locale, url }]);
      await page.goto(url + (app === "admin" ? "/orders" : "/account/orders"));
      const heading = page.getByRole("main").getByRole("heading", { level: 1 });
      await expect(heading).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await page.bringToFront();
      const skip = page.locator(app === "admin" ? 'a[href="#main"]' : 'a[href="#student-work"]');
      await act("Tab", (await skip.innerText()).trim()); await expect(skip).toBeFocused();
      await input(page, "Enter");
      await expect(page.locator(":target")).toHaveAttribute("id", app === "admin" ? "main" : "student-work");
      await input(page, "Home"); await act("D", /landmark|banner|navigation|main/i);
      await input(page, "Home"); await act("H", (await heading.innerText()).trim());
      if (app === "admin") {
        await input(page, "Home"); await act("T", /table/i);
        await act("TableRight", /column|row/i);
      }
      const banner = page.getByRole("banner");
      const theme = banner.getByRole("button", { name: vi ? /^Chuyển sang chế độ/ : /^Switch to .* mode$/ });
      const language = banner.getByRole("button", { name: lang });
      const trigger = banner.getByRole("button", { name: account });
      await theme.focus();
      await act("Tab", lang); await expect(language).toBeFocused();
      await act("Tab", account); await expect(trigger).toBeFocused();
      await act("ShiftTab", lang); await expect(language).toBeFocused();
      await act("Tab", account);
      menuStage = "identify-trigger";
      triggerId = await trigger.getAttribute("id") ?? "";
      expect(triggerId).not.toBe("");
      // Radix hides the background header from the accessibility tree while the modal menu is open.
      const openTrigger = page.locator(await trigger.evaluate(el => "button#" + CSS.escape(el.id)));
      await act("Enter", /menu/i);
      menuStage = "trigger-expanded";
      await expect(openTrigger).toHaveAttribute("aria-expanded", "true");
      menuStage = "menu-visible";
      const menu = page.getByRole("menu");
      await expect(menu).toBeVisible();
      menuStage = "trigger-controls-menu";
      const menuId = await menu.getAttribute("id") ?? "";
      expect(menuId).toBeTruthy();
      await expect(openTrigger).toHaveAttribute("aria-controls", menuId);
      await act("ArrowDown", /menu item|Đổi mật khẩu|Đăng xuất|Change password|Log out|Sign out/i);
      menuStage = "arrow-focus";
      await expect(menu.getByRole("menuitem").and(page.locator(":focus"))).toHaveCount(1);
      await act("Escape", account);
      menuStage = "escape-focus";
      await expect(trigger).toBeFocused();
      menuStage = "trigger-collapsed";
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      note.result = "passed";
    } finally {
      if (note.result === "incomplete" && menuStage) {
        const focus = await page.evaluate(id => {
          const el = document.activeElement, button = document.getElementById(id);
          const menu = document.querySelector('[role="menu"]');
          const items = Array.from(menu?.querySelectorAll('[role="menuitem"]') ?? []);
          return { trigger: el === button, menu: el === menu, itemIndex: items.indexOf(el as Element),
            expanded: button?.getAttribute("aria-expanded") === "true", menuPresent: !!menu };
        }, triggerId).catch(() => null);
        Object.assign(note, { menuFailure: { stage: menuStage, focus, lastPhrase } });
      }
      await mkdir(path.join(dir, "receipts"), { recursive: true });
      await writeFile(path.join(dir, "receipts", `${app}-${locale}.json`), JSON.stringify(note, null, 2));
    }
  });
}
