import { expect, test, type Locator, type Page } from "@playwright/test";
import { ADMIN_URL, adminApi, loginAdmin, RUN_ID } from "./helpers/editor-qa";
import { allSections, getStructure, type Structure } from "./helpers/wave-2b";

async function createExamWithSection(suffix: string, data: Record<string, unknown>, subjectCode: string) {
  const admin = await adminApi();
  try {
    const response = await admin.api.post(`${ADMIN_URL}/api/v1/admin/exams`, {
      headers: { ...admin.headers, "idempotency-key": crypto.randomUUID() },
      data: { code: `UX-${suffix}-${RUN_ID}`.toUpperCase(), name: `UX ${suffix}`, buildMode: "STANDARD", ...data },
    });
    expect(response.status(), await response.text()).toBe(201);
    const { id } = (await response.json()) as { id: string };
    const section = allSections(await getStructure(admin, id)).find((item) => item.subjectCode === subjectCode);
    expect(section).toBeDefined();
    return { id, section: section! };
  } finally {
    await admin.api.dispose();
  }
}

async function createTsa(suffix: string) {
  const { id, section } = await createExamWithSection(suffix, { kind: "TSA", scope: "FULL", maxScore: 100, durationMinutes: null }, "TOAN");
  return { id, math: section };
}

/** Bài Tiếng Anh HSA theo môn: bảng dòng lấy câu dài nhất (11 dòng), dòng cuối nằm dưới mép màn hình. */
function createLongRowList(suffix: string) {
  return createExamWithSection(suffix, { kind: "HSA", scope: "SUBJECT", subjectCode: "ANH" }, "ANH");
}

async function expectLocated(row: Locator) {
  await expect(row).toBeInViewport();
  await expect.poll(() => row.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const toolbar = document.querySelector('[data-testid="structure-toolbar"]')!.getBoundingClientRect();
    return el.contains(document.activeElement) && rect.top >= toolbar.bottom && rect.bottom <= window.innerHeight;
  })).toBe(true);
}

async function setSubjectStates(page: Page, examId: string) {
  await page.route(`**/api/v1/admin/exams/${examId}/structure`, async (route) => {
    const response = await route.fetch();
    const structure: Structure = await response.json();
    const sections = allSections(structure);
    // Chỉ Vật lí thiếu nhóm câu: số câu phải thẳng cột cả khi có và không có biểu tượng lỗi.
    sections.find((section) => section.subjectCode === "LY")!.blocks = [];
    const sectionStates = sections.map(({ id: sectionId, subjectCode }) => ({
      sectionId, subjectCode, state: subjectCode === "LY" ? "INCOMPLETE" : subjectCode === "VAN" ? "CHECKED" : "NEEDS_CHECK",
    }));
    await route.fulfill({ response, json: { ...structure, sectionStates } });
  });
}

/**
 * UNI-3062: bước 2 chỉ hiện cảnh báo kiểm nguồn sau khi phiên đã chạy kiểm ở bước 4 và lần kiểm còn lỗi ở môn.
 * Cố định lần kiểm đó: một lỗi ở mỗi môn đang "Cần kiểm tra lại", rồi đánh dấu phiên (sessionStorage của thẻ).
 */
async function seedSessionCheck(page: Page, examId: string, markSession = true) {
  await page.route(`**/api/v1/admin/exams/${examId}/check`, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const structure = await getStructureFor(examId);
    const issues = allSections(structure).filter((section) => !["LY", "VAN"].includes(section.subjectCode)).map((section) => ({
      key: `row-${section.id}`, code: "ROW_SHORTAGE", severity: "ERROR", subjectCode: section.subjectCode, sectionId: section.id,
      message: { vi: "Không đủ nguồn.", en: "Not enough questions." },
    }));
    await route.fulfill({ json: {
      examId, status: "INVALID", checkedAt: new Date().toISOString(), stale: false, issueCount: issues.length,
      groups: [{ group: "SOURCE", status: "FAIL", issues }], paths: [], listingCheck: { status: "PASS", issues: [] },
    } });
  });
  if (markSession) await markCheckRan(page, examId);
}

async function markCheckRan(page: Page, examId: string) {
  await page.addInitScript((key) => {
    try { window.sessionStorage.setItem(key, "1"); } catch { /* trang ngoài ứng dụng quản trị */ }
  }, `thi360.exam-check-ran.${examId}`);
}

async function getStructureFor(examId: string) {
  const admin = await adminApi();
  try {
    return await getStructure(admin, examId);
  } finally {
    await admin.api.dispose();
  }
}

function textLines(label: Locator) {
  return label.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return Array.from(range.getClientRects(), ({ left, right, bottom }) => ({ left, right, bottom }));
  });
}

function expectAligned(description: string, ...positions: number[]) {
  expect(Math.max(...positions) - Math.min(...positions), description).toBeLessThanOrEqual(1);
}

for (const theme of ["light", "dark"] as const) {
  test(`Dòng môn căn số câu theo tên và xếp nhãn thẳng mép ở hàng dưới (1280px, ${theme})`, async ({ context, page }, testInfo) => {
    await loginAdmin(context, "vi");
    await context.addCookies([{ name: "thi360_theme", value: theme, url: ADMIN_URL }]);
    const { id, math } = await createTsa(`ROWS-${theme}`);
    await page.setViewportSize({ width: 1280, height: 720 });
    await setSubjectStates(page, id);
    await seedSessionCheck(page, id);
    await page.goto(`${ADMIN_URL}/exams/${id}/structure?section=${math.id}`);
    const list = page.getByRole("navigation", { name: "Cấu trúc" });
    const subject = list.getByRole("button", { name: /^Môn Toán học/ });
    await expect(subject).toHaveAttribute("aria-current", "true");
    await expect(subject.locator("xpath=ancestor::li[1]")).toHaveClass(/\bbg-primary-100\b/);
    await expect(list.getByRole("button", { name: /^Vật lí .*có lỗi cần xử lý$/ })).toBeVisible();
    await list.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const mathPart = list.getByRole("button", { name: /^Tư duy Toán học / });
    const [partMeta] = await textLines(mathPart.getByText("40 câu · 60 phút", { exact: true }));
    const rows = await Promise.all(["Môn Toán học", "Môn Ngữ văn", "Vật lí", "Hóa học", "Sinh học"].map(async (label) => {
      const title = list.getByText(label, { exact: true });
      const row = title.locator("xpath=ancestor::li[1]");
      await expect(row).toBeInViewport({ ratio: 1 });
      const [lines, counts, chip, background] = await Promise.all([
        textLines(title), textLines(row.getByText(/^\d+ câu$/)), row.locator("[data-tone]").boundingBox(), row.boundingBox(),
      ]);
      expect(lines, label).toHaveLength(1);
      expect(counts, label).toHaveLength(1);
      expectAligned(`Chân chữ tên và số câu: ${label}`, lines[0]!.bottom, counts[0]!.bottom);
      expectAligned(`Mép trái tên và nhãn: ${label}`, lines[0]!.left, chip!.x);
      expect(chip!.y, label).toBeGreaterThanOrEqual(lines[0]!.bottom);
      expect(chip!.x).toBeGreaterThanOrEqual(background!.x);
      expect(chip!.x + chip!.width).toBeLessThanOrEqual(background!.x + background!.width);
      expect(chip!.y).toBeGreaterThanOrEqual(background!.y);
      expect(chip!.y + chip!.height).toBeLessThanOrEqual(background!.y + background!.height);
      return { left: chip!.x, right: counts[0]!.right, height: background!.height };
    }));
    expectAligned("Mép trái các nhãn", ...rows.map((row) => row.left));
    expectAligned("Mép phải số câu với dòng phần", partMeta!.right, ...rows.map((row) => row.right));
    expectAligned("Chiều cao các dòng môn có tên một dòng", ...rows.map((row) => row.height));
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await testInfo.attach(`subject-list-1280-${theme}.png`, { body: await list.screenshot(), contentType: "image/png" });
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`Nhãn kiểm nguồn: chỉ hiện sau khi phiên đã chạy kiểm; ở đầu panel môn, Tab mở giải thích và tới được bước 4 ở 390px (${theme})`, async ({ context, page }) => {
    await loginAdmin(context, "vi");
    await context.addCookies([{ name: "thi360_theme", value: theme, url: ADMIN_URL }]);
    const { id, math } = await createTsa(`HINT-${theme}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await setSubjectStates(page, id);
    await seedSessionCheck(page, id, false);
    await page.goto(`${ADMIN_URL}/exams/${id}/structure?section=${math.id}`);
    const list = page.getByRole("navigation", { name: "Cấu trúc" });
    await expect(page.getByText("Đã phân bổ", { exact: true })).toBeVisible();
    // Chưa chạy kiểm trong phiên: không có cảnh báo của bước 4 ở bước 2.
    await expect(page.getByText("Cần kiểm tra lại")).toHaveCount(0);
    await markCheckRan(page, id);
    await page.reload();
    const trigger = page.getByRole("button", { name: "Cần kiểm tra lại: Toán học" });
    await expect(trigger).toBeVisible();
    // Danh sách trái chỉ giữ nhãn, không có nút mở giải thích.
    await expect(list.getByText("Cần kiểm tra lại").first()).toBeVisible();
    await expect(list.getByRole("button", { name: /Cần kiểm tra lại/ })).toHaveCount(0);
    const bounds = await list.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
    const overflow = await list.getByRole("list").first().evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await trigger.focus();
    const help = page.getByRole("dialog");
    await expect(help).toContainText("“Kiểm tra cấu trúc” chỉ soát cấu hình");
    await expect(trigger).toHaveAccessibleDescription(/Nguồn câu của môn chưa được xác nhận/);
    const box = await help.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    await page.keyboard.press("Tab");
    await expect(help.getByRole("link", { name: "Mở bước 4" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/exams/${id}/review$`));
  });
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`Mở chỗ lỗi cuộn và đặt tiêu điểm đúng dòng lấy câu; tải lại và Back vẫn đúng (${viewport.width}px)`, async ({ context, page }) => {
    await loginAdmin(context, "vi");
    await page.setViewportSize(viewport);
    const { id, section } = await createLongRowList(`ROW-${viewport.width}`);
    const block = section.blocks!.at(-1)!;
    // Cố định kết quả kiểm nguồn; cấu trúc và ID dòng lấy từ bài mới trên máy chủ.
    await page.route(`**/api/v1/admin/exams/${id}/check`, (route) => route.fulfill({ json: {
      examId: id, status: "INVALID", checkedAt: new Date().toISOString(), stale: false, issueCount: 1,
      groups: [{ group: "SOURCE", status: "FAIL", issues: [{ key: "row", code: "ROW_SHORTAGE", severity: "ERROR",
        subjectCode: "ANH", target: { sectionId: section.id, blockId: block.id },
        message: { vi: "Không đủ nguồn cho dòng được chọn.", en: "Not enough questions for this row." } }] }],
      paths: [], listingCheck: { status: "PASS", issues: [] },
    } }));
    // Ở bước 4 không có DOM của dòng: đo đúng dòng ở bước 2 khi chưa mở liên kết định vị.
    await page.goto(`${ADMIN_URL}/exams/${id}/structure?section=${section.id}`);
    const row = page.locator(`[data-form-row="${block.id}"]`);
    await expect(row).toBeVisible();
    await expect.poll(() => row.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(viewport.height);

    await page.goto(`${ADMIN_URL}/exams/${id}/review`);
    await page.getByRole("link", { name: /^Mở chỗ lỗi:/ }).click();
    await expectLocated(row);
    await page.reload();
    await expectLocated(row);
    await page.goto(`${ADMIN_URL}/exams/${id}/review`);
    await page.goBack();
    await expectLocated(row);
  });
}
