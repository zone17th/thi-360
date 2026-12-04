import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  ensureDsReady,
  getAttemptStateApi,
  purchaseExamViaUi,
  startAttemptFromPrepare,
  waitForSavedStatus,
} from "./helpers/attempt-fixtures";
import { createVerifiedAccount } from "./helpers/mail";

type ShortcutQuestionType = "SINGLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "MATCHING";

interface AttemptItemSnapshot {
  itemId: string;
  parentItemId?: string | null;
  displayNo?: number;
  questionType?: string;
  optionOrder?: string[];
  flagged?: boolean;
  answer?: {
    type?: string;
    optionId?: string | null;
    statements?: Record<string, boolean | null>;
    text?: string;
    pairs?: Record<string, string | null>;
  } | null;
  questionBody?: {
    type?: string;
    options?: Array<{ id: string }>;
    statements?: Array<{ id: string }>;
    left?: Array<{ id: string }>;
    right?: Array<{ id: string }>;
  } | null;
}

interface AttemptStateWithItems {
  parts: Array<{
    partId: string;
    state: string;
    items?: AttemptItemSnapshot[];
  }>;
}

function orderOptionIds(options: ReadonlyArray<{ id: string }>, optionOrder?: readonly string[]): string[] {
  if (!optionOrder || optionOrder.length === 0) return options.map((option) => option.id);
  const position = new Map(optionOrder.map((id, index) => [id, index]));
  return [...options]
    .sort((a, b) => {
      const pa = position.get(a.id);
      const pb = position.get(b.id);
      if (pa === undefined && pb === undefined) return options.indexOf(a) - options.indexOf(b);
      if (pa === undefined) return 1;
      if (pb === undefined) return -1;
      return pa - pb;
    })
    .map((option) => option.id);
}

async function readOpenPartItems(page: Page, attemptId: string): Promise<AttemptItemSnapshot[]> {
  const state = (await getAttemptStateApi(page.request, attemptId)) as unknown as AttemptStateWithItems;
  const openPart = state.parts.find((part) => part.state === "OPEN");
  expect(openPart, `Lượt ${attemptId} phải có phần ở trạng thái OPEN`).toBeDefined();
  return openPart!.items ?? [];
}

async function readServerItem(page: Page, attemptId: string, itemId: string): Promise<AttemptItemSnapshot> {
  const items = await readOpenPartItems(page, attemptId);
  const matched = items.find((item) => item.itemId === itemId);
  expect(matched, `Không tìm thấy câu ${itemId} trong phần OPEN của lượt ${attemptId}`).toBeDefined();
  return matched!;
}

function questionSection(page: Page, itemId: string): Locator {
  return page.locator(`section[aria-labelledby="${itemId}-title"]`);
}

function navAside(page: Page): Locator {
  return page.locator('aside[aria-label="Danh sách câu hỏi"]');
}

function navButton(page: Page, displayNo: number): Locator {
  return navAside(page).locator("button").filter({ hasText: new RegExp(`^${displayNo}$`) });
}

function activeNavButton(page: Page): Locator {
  return navAside(page).locator('button[aria-current="step"]');
}

async function waitForScrollToSettle(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<boolean>((resolve) => {
              const startY = window.scrollY;
              let frames = 0;
              const step = () => {
                if (Math.abs(window.scrollY - startY) >= 0.5) {
                  resolve(false);
                  return;
                }
                frames += 1;
                if (frames >= 5) {
                  resolve(true);
                  return;
                }
                requestAnimationFrame(step);
              };
              requestAnimationFrame(step);
            }),
        ),
      { timeout: 10_000 },
    )
    .toBe(true);
}

async function jumpToQuestion(page: Page, displayNo: number): Promise<void> {
  await navButton(page, displayNo).click();
  await expect(activeNavButton(page)).toHaveText(String(displayNo));
  await waitForScrollToSettle(page);
  // Kiểm lại sau khi cuộn dừng vì khóa updateActiveOnScroll chỉ giữ 450 ms.
  await expect(activeNavButton(page)).toHaveText(String(displayNo));
}

async function pressNavShortcut(page: Page, key: "n" | "p", expectedDisplayNo: number): Promise<void> {
  await page.keyboard.press(key);
  await expect(activeNavButton(page)).toHaveText(String(expectedDisplayNo));
  await waitForScrollToSettle(page);
  await expect(activeNavButton(page)).toHaveText(String(expectedDisplayNo));
}

function pickInteriorLeaf(
  items: readonly AttemptItemSnapshot[],
  questionType: ShortcutQuestionType,
  maxDisplayNo: number,
): AttemptItemSnapshot {
  const sorted = [...items].sort((a, b) => (a.displayNo ?? 0) - (b.displayNo ?? 0));
  const matched = sorted.find(
    (item) =>
      !item.parentItemId &&
      item.questionType === questionType &&
      typeof item.displayNo === "number" &&
      item.displayNo > 1 &&
      item.displayNo < maxDisplayNo,
  );
  expect(matched, `Phần OPEN phải có câu đơn ${questionType} nằm trong khoảng 2..${maxDisplayNo - 1}`).toBeDefined();
  return matched!;
}

test.describe("QA1 D-86(b) · Phím tắt n/p/f/1–4 và mũi tên trong bài thi TSA", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    await ensureDsReady(browser);
  });

  test("DS-TSA-FULL Phần 1: kiểm 1–4, n/p, f, ô nhập trả lời ngắn và phím mũi tên trong bảng kéo thả", async ({
    context,
    page,
  }) => {
    test.setTimeout(180_000);

    const { cookies } = await createVerifiedAccount("qa.tsa.shortcuts");
    await context.addCookies(cookies);

    const { entitlementId } = await purchaseExamViaUi(page, "DS-TSA-FULL");
    const attemptId = await startAttemptFromPrepare(page, entitlementId);

    const fieldset = page.locator("main fieldset[data-attempt-question-fieldset]");
    await expect(fieldset).toBeVisible({ timeout: 30_000 });
    await expect(fieldset).not.toHaveAttribute("disabled", "", { timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Hoàn thành phần" })).toBeEnabled({ timeout: 20_000 });
    await expect(navAside(page)).toBeVisible({ timeout: 15_000 });

    const openItems = await readOpenPartItems(page, attemptId);
    expect(openItems.every((item) => !item.parentItemId && item.questionType !== "QUESTION_SET")).toBe(true);
    const maxDisplayNo = Math.max(...openItems.map((item) => item.displayNo ?? 0));
    expect(maxDisplayNo).toBeGreaterThanOrEqual(4);

    const singleChoice = pickInteriorLeaf(openItems, "SINGLE_CHOICE", maxDisplayNo);
    const trueFalse = pickInteriorLeaf(openItems, "TRUE_FALSE", maxDisplayNo);
    const shortAnswer = pickInteriorLeaf(openItems, "SHORT_ANSWER", maxDisplayNo);
    const matching = pickInteriorLeaf(openItems, "MATCHING", maxDisplayNo);

    expect(singleChoice.questionBody?.options).toHaveLength(4);
    expect((trueFalse.questionBody?.statements ?? []).length).toBeGreaterThanOrEqual(1);
    expect((matching.questionBody?.left ?? []).length).toBeGreaterThanOrEqual(2);
    expect((matching.questionBody?.right ?? []).length).toBeGreaterThanOrEqual(2);

    await test.step("1. Câu một lựa chọn: phím 1–4 chọn đúng phương án theo thứ tự hiển thị và lưu lên máy chủ", async () => {
      await jumpToQuestion(page, singleChoice.displayNo!);

      const scSection = questionSection(page, singleChoice.itemId);
      const scRadios = scSection.locator('[data-question-options] input[type="radio"]');
      await expect(scRadios).toHaveCount(4);

      const orderedOptions = orderOptionIds(singleChoice.questionBody!.options!, singleChoice.optionOrder);
      expect(orderedOptions).toHaveLength(4);

      for (let idx = 0; idx < 4; idx += 1) {
        await page.keyboard.press(String(idx + 1));
        for (let optIdx = 0; optIdx < 4; optIdx += 1) {
          if (optIdx === idx) {
            await expect(scRadios.nth(optIdx)).toBeChecked();
          } else {
            await expect(scRadios.nth(optIdx)).not.toBeChecked();
          }
        }
      }

      await expect
        .poll(async () => (await readServerItem(page, attemptId, singleChoice.itemId)).answer?.optionId ?? null, {
          timeout: 15_000,
        })
        .toBe(orderedOptions[3]!);
      await waitForSavedStatus(page);

      await page.keyboard.press("1");
      await expect(scRadios.nth(0)).toBeChecked();
      await expect(scRadios.nth(3)).not.toBeChecked();
      await expect
        .poll(async () => (await readServerItem(page, attemptId, singleChoice.itemId)).answer?.optionId ?? null, {
          timeout: 15_000,
        })
        .toBe(orderedOptions[0]!);
      await waitForSavedStatus(page);
    });

    await test.step("3. Phím f gắn cờ rồi bỏ cờ câu đang xem trên nút danh sách, nút cờ và máy chủ", async () => {
      const scSection = questionSection(page, singleChoice.itemId);
      const scNavBtn = navButton(page, singleChoice.displayNo!);

      await expect(scNavBtn).toHaveAttribute("data-flagged", "false");
      await expect(scSection.getByRole("button", { name: "Đánh dấu xem lại" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      await page.keyboard.press("f");
      await expect(scNavBtn).toHaveAttribute("data-flagged", "true");
      await expect(scSection.getByRole("button", { name: "Bỏ đánh dấu" })).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(async () => Boolean((await readServerItem(page, attemptId, singleChoice.itemId)).flagged), {
          timeout: 15_000,
        })
        .toBe(true);

      await page.keyboard.press("f");
      await expect(scNavBtn).toHaveAttribute("data-flagged", "false");
      await expect(scSection.getByRole("button", { name: "Đánh dấu xem lại" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      await expect
        .poll(async () => Boolean((await readServerItem(page, attemptId, singleChoice.itemId)).flagged), {
          timeout: 15_000,
        })
        .toBe(false);
      await waitForSavedStatus(page);
    });

    await test.step("2a. Phím n/p ở câu một lựa chọn đổi đúng số câu đang xem", async () => {
      await pressNavShortcut(page, "n", singleChoice.displayNo! + 1);
      await pressNavShortcut(page, "p", singleChoice.displayNo!);
    });

    await test.step("4a + 2b. Câu đúng/sai: phím 1–4 không làm đổi đáp án; n/p vẫn chuyển câu", async () => {
      await jumpToQuestion(page, trueFalse.displayNo!);

      const tfSection = questionSection(page, trueFalse.itemId);
      const tfChecked = tfSection.locator('input[type="radio"]:checked');
      await expect(tfChecked).toHaveCount(0);

      for (const digit of ["1", "2", "3", "4"]) {
        await page.keyboard.press(digit);
      }
      await expect(tfChecked).toHaveCount(0);

      const firstStmtId = trueFalse.questionBody!.statements![0]!.id;
      const firstTrueRadio = tfSection.getByRole("radio", { name: "Đúng" }).first();
      await firstTrueRadio.click();
      await expect(firstTrueRadio).toBeChecked();
      await expect(tfChecked).toHaveCount(1);
      await waitForSavedStatus(page);
      await expect
        .poll(
          async () =>
            (await readServerItem(page, attemptId, trueFalse.itemId)).answer?.statements?.[firstStmtId] ?? null,
          { timeout: 15_000 },
        )
        .toBe(true);

      // Đưa tiêu điểm khỏi <input type="radio"> (vốn bị isEditableKeyboardTarget bỏ qua) để thử trực tiếp nhánh 1–4.
      const tfNavBtn = navButton(page, trueFalse.displayNo!);
      await tfNavBtn.focus();
      await expect(tfNavBtn).toBeFocused();

      for (const digit of ["1", "2", "3", "4"]) {
        await page.keyboard.press(digit);
      }
      await expect(firstTrueRadio).toBeChecked();
      await expect(tfChecked).toHaveCount(1);
      expect((await readServerItem(page, attemptId, trueFalse.itemId)).answer?.statements).toEqual({
        [firstStmtId]: true,
      });

      await pressNavShortcut(page, "n", trueFalse.displayNo! + 1);
      await pressNavShortcut(page, "p", trueFalse.displayNo!);
    });

    await test.step("5 + 2c. Câu trả lời ngắn: gõ n, p, f, 1 trong ô nhập không đổi câu/cờ; bỏ tiêu điểm thì n/p hoạt động", async () => {
      await jumpToQuestion(page, shortAnswer.displayNo!);

      const saSection = questionSection(page, shortAnswer.itemId);
      const saInput = saSection.locator(`input[id="${shortAnswer.itemId}-input"]`);
      const saNavBtn = navButton(page, shortAnswer.displayNo!);
      await expect(saNavBtn).toHaveAttribute("data-flagged", "false");

      await saInput.click();
      await expect(saInput).toBeFocused();

      await page.keyboard.press("n");
      await page.keyboard.press("p");
      await page.keyboard.press("f");
      await page.keyboard.press("1");

      await expect(saInput).toHaveValue("npf1");
      await expect(activeNavButton(page)).toHaveText(String(shortAnswer.displayNo!));
      await expect(saNavBtn).toHaveAttribute("data-flagged", "false");
      await expect(saSection.getByRole("button", { name: "Đánh dấu xem lại" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      await saInput.evaluate((el: HTMLElement) => el.blur());
      await pressNavShortcut(page, "n", shortAnswer.displayNo! + 1);
      await pressNavShortcut(page, "p", shortAnswer.displayNo!);
    });

    await test.step("4b + 6 + 2d. Câu kéo thả: 1–4 không ghép thẻ; mũi tên trong bảng không đổi câu; n/p trên thẻ vẫn đổi câu", async () => {
      await jumpToQuestion(page, matching.displayNo!);

      const matchSection = questionSection(page, matching.itemId);
      await expect(matchSection.locator("[data-matching-slot]")).toHaveCount(matching.questionBody!.left!.length, {
        timeout: 20_000,
      });
      await expect(matchSection.locator("[data-matching-card]")).toHaveCount(matching.questionBody!.right!.length, {
        timeout: 20_000,
      });
      await expect(matchSection.getByText("Kéo thả", { exact: true })).toBeVisible();

      const firstCard = matchSection.locator("[data-matching-card]").first();
      const secondCard = matchSection.locator("[data-matching-card]").nth(1);
      await firstCard.focus();
      await expect(firstCard).toBeFocused();
      await waitForScrollToSettle(page);
      await expect(activeNavButton(page)).toHaveText(String(matching.displayNo!));

      for (const digit of ["1", "2", "3", "4"]) {
        await page.keyboard.press(digit);
      }
      await expect(matchSection.locator('[data-matching-slot][data-slot-filled="true"]')).toHaveCount(0);
      await expect(matchSection.locator('[data-matching-card][aria-pressed="true"]')).toHaveCount(0);
      expect(Object.keys((await readServerItem(page, attemptId, matching.itemId)).answer?.pairs ?? {})).toHaveLength(0);

      await page.keyboard.press("ArrowRight");
      await expect(secondCard).toBeFocused();
      await expect(activeNavButton(page)).toHaveText(String(matching.displayNo!));

      await page.keyboard.press("ArrowLeft");
      await expect(firstCard).toBeFocused();
      await expect(activeNavButton(page)).toHaveText(String(matching.displayNo!));

      const firstSlotBtn = matchSection.locator("[data-matching-slot-button]").first();
      const secondSlotBtn = matchSection.locator("[data-matching-slot-button]").nth(1);
      await firstSlotBtn.focus();
      await expect(firstSlotBtn).toBeFocused();

      await page.keyboard.press("ArrowRight");
      await expect(secondSlotBtn).toBeFocused();
      await expect(activeNavButton(page)).toHaveText(String(matching.displayNo!));

      await page.keyboard.press("ArrowLeft");
      await expect(firstSlotBtn).toBeFocused();
      await expect(activeNavButton(page)).toHaveText(String(matching.displayNo!));

      await firstCard.focus();
      await expect(firstCard).toBeFocused();
      await expect(activeNavButton(page)).toHaveText(String(matching.displayNo!));
      await pressNavShortcut(page, "n", matching.displayNo! + 1);
      await pressNavShortcut(page, "p", matching.displayNo!);

      await firstCard.focus();
      await expect(firstCard).toBeFocused();
      await expect(activeNavButton(page)).toHaveText(String(matching.displayNo!));
      await pressNavShortcut(page, "p", matching.displayNo! - 1);
      await pressNavShortcut(page, "n", matching.displayNo!);
    });
  });
});
