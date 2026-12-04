import { expect, test, type Locator } from "@playwright/test";
import { ADMIN_URL, adminApi, loginAdmin, RUN_ID } from "./helpers/editor-qa";
import { allSections, getStructure } from "./helpers/wave-2b";

async function createTsa(suffix: string) {
  const admin = await adminApi();
  try {
    const response = await admin.api.post(`${ADMIN_URL}/api/v1/admin/exams`, {
      headers: { ...admin.headers, "idempotency-key": crypto.randomUUID() },
      data: { code: `UX-${suffix}-${RUN_ID}`.toUpperCase(), name: `TSA UX ${suffix}`, kind: "TSA",
        scope: "FULL", buildMode: "STANDARD", maxScore: 100, durationMinutes: null },
    });
    expect(response.status(), await response.text()).toBe(201);
    const { id } = (await response.json()) as { id: string };
    const math = allSections(await getStructure(admin, id)).find((section) => section.subjectCode === "TOAN");
    expect(math?.blocks?.length).toBeGreaterThan(20);
    return { id, math: math! };
  } finally {
    await admin.api.dispose();
  }
}

async function expectLocated(row: Locator) {
  await expect(row).toBeInViewport();
  await expect.poll(() => row.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const toolbar = document.querySelector('[data-testid="structure-toolbar"]')!.getBoundingClientRect();
    return el.contains(document.activeElement) && rect.top >= toolbar.bottom && rect.bottom <= window.innerHeight;
  })).toBe(true);
}

for (const theme of ["light", "dark"] as const) {
  test(`Nhãn kiểm nguồn: Tab mở giải thích và tới được bước 4 ở 390px (${theme})`, async ({ context, page }) => {
    await loginAdmin(context, "vi");
    await context.addCookies([{ name: "thi360_theme", value: theme, url: ADMIN_URL }]);
    const { id, math } = await createTsa(`HINT-${theme}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route(`**/api/v1/admin/exams/${id}/structure`, async (route) => {
      const response = await route.fetch();
      const structure = await response.json();
      await route.fulfill({ response, json: { ...structure, sectionStates: [{ sectionId: math.id, subjectCode: "TOAN", state: "NEEDS_CHECK" }] } });
    });
    await page.goto(`${ADMIN_URL}/exams/${id}/structure`);
    const trigger = page.getByRole("button", { name: /Cần kiểm tra lại/ });
    await trigger.locator("xpath=ancestor::li[1]").locator("[data-list-item]").focus();
    await page.keyboard.press("Tab");
    await expect(trigger).toBeFocused();
    const help = page.getByRole("dialog");
    await expect(help).toContainText("“Kiểm tra cấu trúc” chỉ soát cấu hình");
    await expect(trigger).toHaveAccessibleDescription(/kiểm nguồn câu/i);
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
    const { id, math } = await createTsa(`ROW-${viewport.width}`);
    const block = math.blocks![20]!;
    // Cố định kết quả kiểm nguồn; cấu trúc và ID dòng lấy từ bài mới trên máy chủ.
    await page.route(`**/api/v1/admin/exams/${id}/check`, (route) => route.fulfill({ json: {
      examId: id, status: "INVALID", checkedAt: new Date().toISOString(), stale: false, issueCount: 1,
      groups: [{ group: "SOURCE", status: "FAIL", issues: [{ key: "row", code: "ROW_SHORTAGE", severity: "ERROR",
        subjectCode: "TOAN", target: { sectionId: math.id, blockId: block.id },
        message: { vi: "Không đủ nguồn cho dòng được chọn.", en: "Not enough questions for this row." } }] }],
      paths: [], listingCheck: { status: "PASS", issues: [] },
    } }));
    // Ở bước 4 không có DOM của dòng: đo đúng dòng ở bước 2 khi chưa mở liên kết định vị.
    await page.goto(`${ADMIN_URL}/exams/${id}/structure?section=${math.id}`);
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
