import { expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditHorizontalOverflow,
  auditHtmlLang,
  auditThemeApplied,
  cellLabel,
  type MatrixCell,
  type MatrixLang,
} from "./visual-matrix";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const ADMIN_MESSAGES_DIR = resolve(REPO_ROOT, "apps/web-admin/src/messages");
const STUDENT_MESSAGES_DIR = resolve(REPO_ROOT, "apps/web-student/src/messages");
const UI_STRINGS_PATH = resolve(REPO_ROOT, "packages/ui/src/messages/ui-strings.ts");

const VIETNAMESE_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const RAW_I18N_KEY_RE =
  /\b(?:exams|attempt|question|catalog|storefront|prepare|result|review)\.[a-z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)*\b/g;

export interface TsaVisualScreen {
  readonly id: string;
  readonly app: "admin" | "student";
  readonly specRefs: readonly string[];
  readonly description: string;
  readonly dataSource: string;
  readonly excludeSelectors?: readonly string[];
  readonly excludeReason?: string;
}

export const BASE_EXCLUDE_SELECTORS: readonly string[] = [
  "[data-exam-content]",
  "[data-exam-content] *",
  ".katex",
  ".katex *",
  "code",
  "kbd",
  '[data-testid="exam-code"]',
];

let cachedEnglishLabels: readonly string[] | null = null;

type JsonRecord = Record<string, unknown>;

function readJson(path: string): JsonRecord {
  return JSON.parse(readFileSync(path, "utf8")) as JsonRecord;
}

function getPath(root: JsonRecord, path: readonly string[]): unknown {
  let cursor: unknown = root;
  for (const segment of path) {
    if (cursor === null || typeof cursor !== "object" || Array.isArray(cursor)) return undefined;
    cursor = (cursor as JsonRecord)[segment];
  }
  return cursor;
}

function keepDistinctEnglishLabel(enValue: string, viValue: unknown, out: Set<string>): void {
  const trimmed = enValue.trim();
  if (trimmed.length < 4) return;
  if (trimmed.includes("{") || trimmed.includes("<")) return;
  if (!/\p{L}/u.test(trimmed)) return;
  if (typeof viValue === "string" && viValue.trim() === trimmed) return;
  out.add(trimmed);
}

function collectJsonLeaves(enNode: unknown, viNode: unknown, out: Set<string>): void {
  if (typeof enNode === "string") {
    keepDistinctEnglishLabel(enNode, viNode, out);
    return;
  }
  if (enNode === null || typeof enNode !== "object" || Array.isArray(enNode)) return;
  const viObj = viNode !== null && typeof viNode === "object" && !Array.isArray(viNode) ? (viNode as JsonRecord) : {};
  for (const [key, child] of Object.entries(enNode as JsonRecord)) {
    collectJsonLeaves(child, viObj[key], out);
  }
}

function extractBraceBlock(source: string, anchor: string, startAfter = 0): string {
  const idx = source.indexOf(anchor, startAfter);
  if (idx < 0) return "";
  const openIdx = source.indexOf("{", idx + anchor.length);
  if (openIdx < 0) return "";
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) return source.slice(openIdx, i + 1);
    }
  }
  return "";
}

function extractUiStringEntries(block: string): Map<string, string> {
  const entries = new Map<string, string>();
  const propRe = /(\w+):\s*(?:"((?:[^"\\]|\\.)*)"|`([^`$]*)`)/g;
  for (const match of block.matchAll(propRe)) {
    const key = match[1];
    const value = match[2] ?? match[3];
    if (key && value !== undefined) {
      entries.set(key, value.replace(/\\"/g, '"').replace(/\\n/g, " "));
    }
  }
  return entries;
}

function collectUiPackageTsaLabels(out: Set<string>): void {
  const source = readFileSync(UI_STRINGS_PATH, "utf8");
  const viSectionStart = source.indexOf("export const UI_STRINGS_VI");
  const enSectionStart = source.indexOf("export const UI_STRINGS_EN");
  if (viSectionStart < 0 || enSectionStart < 0) return;

  for (const anchor of ["drag:", "wholeItem:"]) {
    const viEntries = extractUiStringEntries(extractBraceBlock(source, anchor, viSectionStart));
    const enEntries = extractUiStringEntries(extractBraceBlock(source, anchor, enSectionStart));
    for (const [key, enValue] of enEntries) {
      keepDistinctEnglishLabel(enValue, viEntries.get(key), out);
    }
  }
}

export function loadTsaEnglishUiLabels(): readonly string[] {
  if (cachedEnglishLabels) return cachedEnglishLabels;
  const out = new Set<string>();

  const adminEn = readJson(resolve(ADMIN_MESSAGES_DIR, "en.json"));
  const adminVi = readJson(resolve(ADMIN_MESSAGES_DIR, "vi.json"));
  collectJsonLeaves(getPath(adminEn, ["exams", "tsa"]), getPath(adminVi, ["exams", "tsa"]), out);

  const studentEn = readJson(resolve(STUDENT_MESSAGES_DIR, "en.json"));
  const studentVi = readJson(resolve(STUDENT_MESSAGES_DIR, "vi.json"));
  collectJsonLeaves(getPath(studentEn, ["attempt", "tsa"]), getPath(studentVi, ["attempt", "tsa"]), out);

  collectUiPackageTsaLabels(out);
  cachedEnglishLabels = [...out].sort((a, b) => b.length - a.length);
  return cachedEnglishLabels;
}

export async function waitForSettled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    if ("fonts" in document) {
      await document.fonts.ready;
    }
    await new Promise<void>((done) => {
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
    });
  });
}

export async function auditRawI18nKeys(page: Page): Promise<string[]> {
  return page.evaluate((patternSource) => {
    const root = document.querySelector("main") ?? document.body;
    if (!root) return [];
    const keyRe = new RegExp(patternSource, "g");
    const hits = new Set<string>();

    const isHiddenStyle = (el: Element): boolean => {
      let cur: Element | null = el;
      while (cur) {
        if (cur.matches("script,style,noscript,template")) return true;
        const style = getComputedStyle(cur);
        if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") return true;
        cur = cur.parentElement;
      }
      return false;
    };

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const value = node.nodeValue?.trim();
      if (!value) continue;
      const parent = node.parentElement;
      if (!parent || isHiddenStyle(parent)) continue;
      for (const match of value.matchAll(keyRe)) {
        hits.add(match[0]);
      }
    }
    return [...hits];
  }, RAW_I18N_KEY_RE.source);
}

export async function auditTsaVisibleLanguage(
  page: Page,
  lang: MatrixLang,
  extraExcludeSelectors: readonly string[] = [],
): Promise<string[]> {
  const excludes = [...BASE_EXCLUDE_SELECTORS, ...extraExcludeSelectors];
  const enLabels = lang === "vi" ? [...loadTsaEnglishUiLabels()] : [];

  return page.evaluate(
    ({ modeLang, excludeList, englishLabels, viDiacriticSource }) => {
      const root = document.querySelector("main") ?? document.body;
      if (!root) return [];

      const viDiacriticRe = new RegExp(viDiacriticSource, "i");
      const labelMatchers = englishLabels.map((label) => {
        const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return {
          label,
          regex: new RegExp(`(?<![A-Za-z])${escaped}(?![A-Za-z])`),
        };
      });

      const isExcluded = (el: Element): boolean => {
        let cur: Element | null = el;
        while (cur) {
          if (cur.matches("script,style,noscript,template,.sr-only,.katex-mathml,[aria-hidden='true']")) {
            return true;
          }
          for (const sel of excludeList) {
            try {
              if (cur.matches(sel)) return true;
            } catch {
              // Bỏ qua selector không hợp lệ nếu có.
            }
          }
          const style = getComputedStyle(cur);
          if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
            return true;
          }
          if (style.overflow !== "visible") {
            const rect = cur.getBoundingClientRect();
            if (rect.width <= 1 && rect.height <= 1) return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const issues: string[] = [];
      const seen = new Set<string>();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const text = node.nodeValue?.replace(/\s+/g, " ").trim();
        if (!text) continue;
        const parent = node.parentElement;
        if (!parent || isExcluded(parent)) continue;

        if (modeLang === "en") {
          if (viDiacriticRe.test(text) && !seen.has(text)) {
            seen.add(text);
            issues.push(`EN có tiếng Việt: "${text.slice(0, 120)}"`);
          }
        } else {
          for (const { label, regex } of labelMatchers) {
            if (regex.test(text)) {
              const hit = `${label} <- "${text.slice(0, 100)}"`;
              if (!seen.has(hit)) {
                seen.add(hit);
                issues.push(`VI còn nhãn EN (${hit})`);
              }
            }
          }
        }
      }
      return issues.slice(0, 20);
    },
    {
      modeLang: lang,
      excludeList: excludes,
      englishLabels: enLabels,
      viDiacriticSource: VIETNAMESE_DIACRITIC_RE.source,
    },
  );
}

export async function captureAndAuditTsaScreen(
  page: Page,
  screen: TsaVisualScreen,
  cell: MatrixCell,
  shotsDir: string,
): Promise<void> {
  mkdirSync(shotsDir, { recursive: true });
  const tag = `${screen.id} [${cellLabel(cell)}]`;
  const shotPath = resolve(shotsDir, `${screen.id}-${cell.lang}-${cell.mode}-${cell.width}.png`);
  await page.screenshot({ path: shotPath, fullPage: true });

  const htmlLang = await auditHtmlLang(page);
  expect.soft(htmlLang, `${tag}: html lang phải là "${cell.lang}"`).toBe(cell.lang);

  const theme = await auditThemeApplied(page);
  if (cell.mode === "dark") {
    expect.soft(theme.luminance, `${tag}: nền tối (${theme.theme ?? "unset"})`).toBeLessThan(0.2);
  } else {
    expect.soft(theme.luminance, `${tag}: nền sáng (${theme.theme ?? "unset"})`).toBeGreaterThan(0.6);
  }

  const overflow = await auditHorizontalOverflow(page);
  expect
    .soft(overflow.scrollWidth, `${tag}: tràn ngang ${overflow.offenders.join("; ")}`)
    .toBeLessThanOrEqual(overflow.clientWidth + 1);

  const rawKeys = await auditRawI18nKeys(page);
  expect.soft(rawKeys, `${tag}: lộ khóa i18n: ${rawKeys.join(", ")}`).toEqual([]);

  const langIssues = await auditTsaVisibleLanguage(page, cell.lang, screen.excludeSelectors);
  expect.soft(langIssues, `${tag}: lẫn ngôn ngữ: ${langIssues.join(" | ")}`).toEqual([]);
}
