import { expect, test, type APIRequestContext } from "@playwright/test";
import { ADMIN_URL, adminApi, loginAdmin, RUN_ID } from "./helpers/editor-qa";

/**
 * Bước 2, vùng sửa FE-3b (UNI-2664): phần có mã của QDA FULL (đủ 6 môn từ mẫu, lưu được) và bài ôn theo môn (uniworkos 1771).
 * Cả hai bài tạo bằng API (mẫu cấu trúc nạp sẵn ở máy chủ).
 */
async function createExam(
  admin: { api: APIRequestContext; headers: Record<string, string> },
  data: Record<string, unknown>,
): Promise<string> {
  const created = await admin.api.post(`${ADMIN_URL}/api/v1/admin/exams`, {
    headers: { ...admin.headers, "idempotency-key": crypto.randomUUID() },
    data,
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  return id;
}

test("QDA FULL: phần 3 liệt kê đủ 6 môn từ mẫu, thêm chỉ tiêu chủ đề rồi lưu", async ({ context, page }) => {
  await loginAdmin(context, "vi");
  const admin = await adminApi();
  const id = await createExam(admin, { code: `QDA-F-E2E-${RUN_ID}`.toUpperCase(), name: `QDA phân bổ ${RUN_ID}`, kind: "QDA", scope: "FULL" });

  await page.goto(`${ADMIN_URL}/exams/${id}/structure`);
  const list = page.getByRole("navigation", { name: "Cấu trúc" });
  await expect(list).toBeVisible();

  // Phần 3 là phần có mã: danh sách môn thay cho ma trận theo từng mã, không còn thao tác gắn tổ hợp.
  const parts = list.locator(":scope > ol > li > button[data-list-item]");
  await parts.nth(3).click();
  const subjects = page.getByRole("table", { name: /Các môn của/ });
  await expect(subjects).toBeVisible();
  await expect(subjects.getByRole("row")).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Gắn tổ hợp" })).toHaveCount(0);

  // Mở môn đầu tiên (Lý — dùng quy tắc MAPID giống HSA theo UNI-1731), bật chế độ Theo ma trận MAPID rồi lưu.
  await subjects.getByRole("button", { name: /^Thiết lập môn/ }).first().click();
  await expect(page.getByTestId("full-form-notice")).toHaveCount(0);
  await page.getByRole("radio", { name: /Theo ma trận MAPID/ }).check();
  await expect(page.getByTestId("mapid-rules-table")).toBeVisible();
  const returnUrl = page.url();
  const [putRes] = await Promise.all([
    page.waitForResponse((res) => res.url().endsWith(`/exams/${id}/structure`) && res.request().method() === "PUT"),
    page.getByRole("button", { name: "Tiếp tục: Thiết lập điểm", exact: true }).click(),
  ]);
  expect(putRes.status(), await putRes.text()).toBe(200);
  await page.waitForURL(/\/exams\/[^/]+\/scoring/);

  await page.goto(returnUrl);
  await expect(page.getByRole("radio", { name: /Theo ma trận MAPID/ })).toBeChecked();
  await expect(page.getByTestId("mapid-rules-table")).toBeVisible();
});

test("bài ôn theo môn (uniworkos 1771): bước 1 không khai số, bước 2 đặt số câu, thời lượng, thang điểm trên màn ma trận như Toán HSA", async ({ context, page }) => {
  await loginAdmin(context, "vi");
  const admin = await adminApi();
  // Bước 1 không gửi cấu trúc, thời lượng, thang điểm; máy chủ nhận cả bài ôn V-ACT (thời lượng chung).
  const id = await createExam(admin, {
    code: `VACT-R-E2E-${RUN_ID}`.toUpperCase(),
    name: `V-ACT bài ôn ${RUN_ID}`,
    kind: "VACT",
    scope: "SUBJECT",
    subjectCode: "ANH",
    buildMode: "REVIEW",
  });

  await page.goto(`${ADMIN_URL}/exams/${id}/structure`);
  await expect(page.locator('[data-form-kind="MATRIX"]')).toBeVisible();
  await expect(page.getByTestId("full-form-notice")).toHaveCount(0);
  const settings = page.getByTestId("review-settings");
  await settings.getByTestId("subject-target-input").fill("10");
  await settings.getByRole("textbox", { name: "Thời lượng (phút)" }).fill("30");
  await settings.getByRole("textbox", { name: "Thang điểm" }).fill("10");
  // Dòng thành phần của môn khai như Toán HSA: số câu của dòng trắc nghiệm.
  await page.getByRole("textbox", { name: /^Số câu của / }).first().fill("10");

  const [patch, put] = await Promise.all([
    page.waitForResponse((item) => item.url().endsWith(`/exams/${id}`) && item.request().method() === "PATCH"),
    page.waitForResponse((item) => item.url().endsWith(`/exams/${id}/structure`) && item.request().method() === "PUT"),
    page.getByRole("button", { name: "Tiếp tục: Thiết lập điểm", exact: true }).click(),
  ]);
  expect(patch.status(), await patch.text()).toBe(200);
  expect(put.status(), await put.text()).toBe(200);

  const exam = (await (await admin.api.get(`${ADMIN_URL}/api/v1/admin/exams/${id}`, { headers: admin.headers })).json()) as {
    durationMinutes: number;
    maxScore: number;
  };
  expect(exam.durationMinutes).toBe(30);
  expect(exam.maxScore).toBe(10);
  const structure = (await (await admin.api.get(`${ADMIN_URL}/api/v1/admin/exams/${id}/structure`, { headers: admin.headers })).json()) as {
    parts: Array<{ questionCount: number; sections: Array<{ questionCount: number; blocks: Array<{ questionCount: number }> }> }>;
  };
  expect(structure.parts[0]!.questionCount).toBe(10);
  expect(structure.parts[0]!.sections[0]!.questionCount).toBe(10);
  expect(structure.parts[0]!.sections[0]!.blocks[0]!.questionCount).toBe(10);
});
