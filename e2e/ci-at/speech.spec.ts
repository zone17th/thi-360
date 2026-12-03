import { expect, test, type Page, type Frame, type ElementHandle, type JSHandle } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { ADMIN_URL, WEB_URL, loginAdmin } from "../tests/helpers/editor-qa";

import { observeMenu } from "./menu-witness";
import { afterArrowFailure, qualified, safeMenu, nativeFault, type ArrowFacts } from "./arrow-failure";

// This anchor precedes fixtures for the next serial case; its budget can only underestimate time left.
let beforeCase = performance.now();
test.afterEach(() => { beforeCase = performance.now(); });
async function bounded<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([work, new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Error("Observation unavailable")), 1000);
  })]); } finally { clearTimeout(timer); }
}

const dir = path.dirname(fileURLToPath(import.meta.url));
const candidate = "6e93aefcd0fb1d491648455bfc1d8eb1b3190aba";
type Key = "Tab" | "ShiftTab" | "Enter" | "Escape" | "ArrowDown" | "Home" | "D" | "H" | "T" | "TableRight";
type Step = { key: Key; speech: string[]; focus: string };
const fold = (s: string) => s.normalize("NFC").toLocaleLowerCase();

async function input(page: Page, key: Key | "CopyLastSpeech", check?: () => Promise<void>, diagnostic = false): Promise<string> {
  const title = await (diagnostic ? bounded(page.title()) : page.title());
  if (!title || ![new URL(WEB_URL).origin, new URL(ADMIN_URL).origin].includes(new URL(page.url()).origin)) throw Error("Unexpected test window");
  await check?.();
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
    let originalUrl = "";
    let lastPhrase: { changed: boolean; matches: boolean; terms: string[] } | undefined;
    const facts: ArrowFacts = { sent: false, reads: 0, inFlight: 0, fault: false };
    type W = ReturnType<typeof observeMenu>;
    let witness: JSHandle<W> | undefined;
    let primary: { error: unknown } | undefined;
    let originalTrigger: ElementHandle<Element> | undefined, originalMenu: ElementHandle<Element> | undefined;
    let diagnostic = false, escapeAttempted = false, escapeReturned = false;
    type PhaseRecord = Record<string, unknown>;
    const traces: PhaseRecord = {};
    let active: PhaseRecord | undefined;
    let diag: PhaseRecord | undefined;
    const caseDeadline = beforeCase + test.info().timeout;
    const remaining = () => caseDeadline - performance.now();
    const running = () => test.info().status === "passed" && !page.isClosed();
    function latch(reason: string) { facts.fault = true; faults.add(reason); }
    const faults = new Set<string>();
    // 72s covers the three guarded native calls, polling, both assertions and bounded observations.
    // Each native call (12s hard limit) also needs at least 16s left at its point of dispatch.
    const failedObservation = () => { latch("observer"); return null; };
    const invalidate = () => latch("page");
    const navigate = (frame: Frame) => { if (frame === page.mainFrame()) invalidate(); };
    async function readState() {
      if (!witness) return failedObservation();
      return bounded(witness.evaluate(w => w.state())).catch(failedObservation);
    }
    async function allowed(afterEscape: boolean, reserve: number) {
      const state = await readState();
      if (!running()) latch("page-or-interruption");
      if (remaining() < reserve) latch("case-deadline");
      if (!state?.same || (!afterEscape && !safeMenu(state))) latch("document-link-or-focus");
      return !facts.fault;
    }
    async function send(key: Key | "CopyLastSpeech", stillActive = () => true) {
      try {
        const value = await input(page, key, async () => {
          if (diagnostic && !(await allowed(escapeAttempted, 16000))) throw Error("Diagnostic guard");
          if (!stillActive()) { latch("expired-poll"); throw Error("Expired speech poll"); }
          if (key === "Escape") {
            if (escapeAttempted) throw Error("Escape already attempted");
            escapeAttempted = true;
          }
        }, diagnostic);
        if (key === "Escape") escapeReturned = true;
        return value;
      } catch (error) { latch(nativeFault(error)); throw error; }
    }
    async function finishPhase() {
      const record = active;
      active = undefined;
      if (record) record.delivery = witness
        ? await bounded(witness.evaluate(w => w.end())).catch(failedObservation) ?? "unavailable" : "unavailable";
    }
    async function persist() {
      const out = path.join(dir, "receipts", `${app}-${locale}.json`);
      await mkdir(path.dirname(out), { recursive: true });
      await writeFile(out + ".tmp", JSON.stringify(note, null, 2));
      await rename(out + ".tmp", out);
    }
    async function act(key: Key, label: string | RegExp, destination = steps) {
      const phase = key === "ArrowDown" || key === "Escape" ? key : null;
      const sample = async (at: "key-return" | "pre-copy" | "post-copy") => {
        if (phase && witness) {
          const state = await bounded(witness.evaluate((w, p) => w.point(p), at)).catch(failedObservation);
          if (!state?.same || (phase === "ArrowDown" && !safeMenu(state))) latch("document-link-or-focus");
        }
      };
      const samples = { count: 0, overflow: false, anyChanged: false, anyMatched: false, anyChangedAndMatched: false, terms: [] as string[] };
      const record = phase ? { speech: samples, delivery: "unavailable" } : undefined;
      if (phase && record) (diag ?? traces)[phase] = record;
      if (menuStage) { menuStage = key + ":previous-phrase"; lastPhrase = undefined; }

      const previous = await send("CopyLastSpeech");
      if (phase && witness) {
        const state = await bounded(witness.evaluate((w, k) => w.arm(k), phase)).catch(failedObservation);
        active = record;
        if (!safeMenu(state)) latch("document-link-or-focus");
      }
      if (menuStage) menuStage = key + ":input";
      await send(key);
      if (key === "ArrowDown") facts.sent = true;
      await sample("key-return");
      if (menuStage) menuStage = key + ":read-phrase";
      await new Promise(resolve => setTimeout(resolve, 900));
      const matches = (phrase: string) => typeof label === "string" ? fold(phrase).includes(fold(label)) : label.test(phrase);
      let excerpts: string[] = [];
      let polling = true;
      try { await expect.poll(async () => {
        facts.inFlight++;
        try {
          if (!polling) throw Error("Speech phase expired");
          await sample("pre-copy");
          const phrase = await send("CopyLastSpeech", () => polling);
          await sample("post-copy");
          if (!polling) throw Error("Speech phase expired");
          if (key === "ArrowDown") facts.reads = Math.min(16, facts.reads + 1);
          const changed = phrase !== previous, matched = matches(phrase);
          if (menuStage) {
            const known = [account, "Hỗ trợ", "Support", "Đổi mật khẩu", "Change password", "Đăng xuất",
              "Log out", "Sign out", "menu item", "menu", "link", "expanded", "collapsed", "scan mode on", "scan mode off"];
            lastPhrase = { changed, matches: matched, terms: known.filter(term => fold(phrase).includes(fold(term))) };
          }
          if (phase) {
            samples.overflow ||= samples.count === 16;
            samples.count = Math.min(16, samples.count + 1);
            samples.anyChanged ||= changed; samples.anyMatched ||= matched;
            samples.anyChangedAndMatched ||= changed && matched;
            for (const term of lastPhrase?.terms ?? []) if (!samples.terms.includes(term)) samples.terms.push(term);
          }
          excerpts = changed && matched ? [phrase] : [];
          return excerpts.length;
        } catch (error) { latch("poll-callback"); throw error; }
        finally { facts.inFlight--; }
      }, { message: `No matching Narrator last-spoken phrase for ${key}`, timeout: 8000 }).toBeGreaterThan(0);
      } catch (error) { if (key === "ArrowDown") facts.readFailure = error; throw error; }
      finally { polling = false; }
      destination.push({ key, speech: excerpts.slice(-3), focus: diagnostic ? String((await readState())?.focus ?? "unavailable") : await page.evaluate(() => {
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
      page.on("framenavigated", navigate);
      page.on("crash", invalidate);
      page.on("close", invalidate);
      page.on("pageerror", invalidate);
      originalUrl = page.url();
      originalTrigger = await trigger.elementHandle();
      expect(await originalTrigger.evaluate(el => el === document.activeElement)).toBe(true);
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
      originalMenu = await menu.elementHandle();
      try {
        witness = await page.evaluateHandle(observeMenu, { button: originalTrigger, popup: originalMenu, url: originalUrl });
      } catch { failedObservation(); }
      async function escapePath(destination: Step[]) {
        await act("Escape", account, destination);
        menuStage = "escape-focus";
        await expect(trigger).toBeFocused();
        const restored = originalTrigger!.evaluate(el => el.isConnected && el === document.activeElement);
        expect(await (diagnostic ? bounded(restored) : restored)).toBe(true);
        menuStage = "trigger-collapsed";
        await expect(trigger).toHaveAttribute("aria-expanded", "false");
        const collapsed = originalTrigger!.evaluate(el => el === document.activeElement &&
          el.isConnected && el.getAttribute("aria-expanded") === "false");
        expect(await (diagnostic ? bounded(collapsed) : collapsed)).toBe(true);
      }
      try {
        await act("ArrowDown", /menu item|Đổi mật khẩu|Đăng xuất|Change password|Log out|Sign out/i);
        menuStage = "arrow-focus";
        try { await expect(menu.getByRole("menuitem").and(page.locator(":focus"))).toHaveCount(1); }
        catch (error) { facts.focusFailure = error; throw error; }
      } catch (error) {
        primary = { error };
        const failureStage = menuStage, phrase = lastPhrase;
        const kind = qualified(error, failureStage, facts);
        const qualification = kind ?? (facts.fault ? "prior-fault" : facts.inFlight ? "pending-read" :
          !facts.sent ? "arrow-did-not-return" : "unrecognized-assertion");
        const snapshot = { stage: failureStage, qualification, assertion: kind === "speech"
          ? { matcher: "toBeGreaterThan", threshold: 0, actual: 0, timeout: 8000 }
          : kind === "focus" ? { matcher: "toHaveCount", expected: 1, actual: 0, timeout: 5000 } : null,
          arrowReturned: facts.sent,
          postReads: facts.reads, pendingReads: facts.inFlight, lastPhrase: phrase };
        await afterArrowFailure(error, !!kind, async () => {
          await finishPhase();
          Object.assign(note, { menuFailure: { ...snapshot, focus: await readState(), faults: [...faults] }, witnesses: traces });
          try { await persist(); } catch (failure) { latch("primary-receipt-write"); throw failure; }
        }, async () => !facts.inFlight && await allowed(false, 72000), async () => {
          diagnostic = true;
          const observed: Step[] = [];
          diag = { result: "incomplete", steps: observed };
          Object.assign(note, { diagnosticEscape: diag });
          try {
            await escapePath(observed);
            if (facts.fault || !running()) throw Error("Diagnostic observations invalidated");
            diag.result = "observed";
          } finally {
            await finishPhase();
            Object.assign(diag, { stage: menuStage, escapeAttempted, escapeReturned, final: await readState(), lastPhrase });
          }
        });
      }
      await finishPhase();
      await escapePath(steps);
      await finishPhase();
      note.result = "passed";
    } catch (error) { primary ??= { error }; throw primary.error; }
    finally {
      // Run every cleanup independently; a receipt or listener failure cannot mask the first error.
      let cleanupFailure: { error: unknown } | undefined;
      async function clean(fn: () => unknown) {
        try { await fn(); } catch (error) { cleanupFailure ??= { error }; }
      }
      await clean(finishPhase);
      await clean(async () => {
        if (note.result === "incomplete" && !("menuFailure" in note) && menuStage) {
          Object.assign(note, { menuFailure: { stage: menuStage, focus: await readState(), lastPhrase } });
        }
      });
      if (witness) {
        const handle = witness;
        await clean(() => bounded(handle.evaluate(w => w.close())));
        await clean(() => bounded(handle.dispose()));
      }
      for (const node of [originalMenu, originalTrigger]) if (node) await clean(() => bounded(node.dispose()));
      await clean(() => page.off("framenavigated", navigate));
      await clean(() => page.off("crash", invalidate));
      await clean(() => page.off("close", invalidate));
      await clean(() => page.off("pageerror", invalidate));
      Object.assign(note, { witnesses: traces, faults: [...faults] });
      if (cleanupFailure) note.result = "incomplete";
      await clean(persist);
      if (primary) throw primary.error;
      if (cleanupFailure) throw cleanupFailure.error;
    }
  });
}
