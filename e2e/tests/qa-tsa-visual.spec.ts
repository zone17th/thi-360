import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { answerUnitAt, ensureDsReady, purchaseExamViaUi, startAttemptFromPrepare, waitForSavedStatus } from "./helpers/attempt-fixtures";
import { ADMIN_URL, adminApi, createKnowledgeTree, loginAdmin, RUN_ID, type AdminApi } from "./helpers/editor-qa";
import { ACCOUNT_PASSWORD, createVerifiedAccount, WEB_URL, type E2eAccount, type SessionCookies } from "./helpers/mail";
import { captureAndAuditTsaScreen, waitForSettled, type TsaVisualScreen } from "./helpers/tsa-visual";
import { applyMatrixCookies, cellLabel, launchMatrixBrowser, matrixCells, openMatrixContext, type MatrixCell } from "./helpers/visual-matrix";
import { allSections, getStructure, publishApi, SOLVER_TIMEOUT_MS, type CheckResult } from "./helpers/wave-2b";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = resolve(HERE, "../shots/qa-tsa-visual");
const SESSION_MAX_AGE_MS = 3 * 60 * 1000;

export const TSA_VISUAL_SCREENS: readonly TsaVisualScreen[] = [
  {
    id: "admin-catalog-tsa",
    app: "admin",
    specRefs: ["R-1", "AC-1..AC-3"],
    description: "Danh mục Cấu hình chung (Kỳ thi) có mã TSA",
    dataSource: "Danh mục /catalog?group=EXAM trên máy chủ thật",
    excludeSelectors: [
      "table tbody td:nth-child(3) span.line-clamp-2",
      "table tbody td:nth-child(4)",
      'ul[role="list"] li button span.line-clamp-2',
      'ul[role="list"] li p.line-clamp-2',
    ],
    excludeReason: "Bảng/thẻ danh mục hiển thị song ngữ cả cột tên tiếng Việt (nameVi) và tên tiếng Anh (nameEn).",
  },
  {
    id: "admin-step1-tsa",
    app: "admin",
    specRefs: ["R-2", "AC-4..AC-11"],
    description: "Bước 1 tạo đề thi chọn kỳ TSA kèm bảng 3 phần và tóm tắt",
    dataSource: "Trang /exams/new chọn mẫu TSA mặc định từ máy chủ",
    excludeSelectors: ["table tbody td:first-child", '[role="option"]'],
    excludeReason: "Tên phần/môn trong bảng cấu trúc khởi tạo và tùy chọn combobox lấy nguyên tên tiếng Việt từ mẫu máy chủ.",
  },
  {
    id: "admin-structure-math-position",
    app: "admin",
    specRefs: ["R-3", "AC-12..AC-20"],
    description: "Cấu trúc Tư duy Toán học (40 vị trí, bảng tổng hợp trên máy chủ)",
    dataSource: "Bản nháp TSA FULL tạo thật từ API (môn TOAN, layout POSITION)",
    excludeSelectors: ['[data-testid="row-topic-label"]', "[data-pending-code] > span:first-child"],
    excludeReason: "Badge chủ đề MathRowBadges và mã MAPID chờ mapping hiển thị tên dữ liệu mẫu từ máy chủ chưa gắn data-exam-content.",
  },
  {
    id: "admin-structure-math-custom-error",
    app: "admin",
    specRefs: ["R-4", "AC-21..AC-27"],
    description: "Cấu trúc Tư duy Toán học ở chế độ phân bổ tùy chỉnh + lỗi ô tỷ lệ % quá 1 chữ số thập phân",
    dataSource: "Bản nháp TSA SUBJECT TOAN tạo thật từ API + nhập 37.55% trên UI",
  },
  {
    id: "admin-structure-reading",
    app: "admin",
    specRefs: ["R-6", "AC-34..AC-40"],
    description: "Cấu trúc Tư duy Đọc hiểu (bảng 10 vị trí câu con + tổng hợp kỹ năng/dạng trả lời)",
    dataSource: "Bản nháp TSA FULL tạo thật từ API (môn DOC_HIEU)",
    excludeSelectors: ["[data-pending-code] > span:first-child"],
    excludeReason: "Mã MAPID chờ mapping hiển thị tên nút kiến thức mẫu từ máy chủ.",
  },
  {
    id: "admin-structure-science-error",
    app: "admin",
    specRefs: ["R-7", "R-8", "AC-41..AC-48"],
    description: "Cấu trúc Tư duy Khoa học (chỉ tiêu dạng trả lời, bảng chuyên đề × độ khó) + lỗi trường số chùm",
    dataSource: "Bản nháp TSA FULL tạo thật từ API (môn HOA) + nhập số chùm không hợp lệ (-1)",
    excludeSelectors: ["[data-pending-code] > span:first-child"],
    excludeReason: "Mã MAPID chờ mapping hiển thị tên nút kiến thức mẫu từ máy chủ.",
  },
  {
    id: "admin-step4-review",
    app: "admin",
    specRefs: ["R-9", "AC-49..AC-52"],
    description: "Bước 4 Kiểm tra cấu hình đề TSA FULL",
    dataSource: "Đề công bố thật DS-TSA-FULL (devdata published-exam-set)",
  },
  {
    id: "admin-preview-tsa",
    app: "admin",
    specRefs: ["R-10", "AC-50..AC-52"],
    description: "Đề xem trước TSA với tab 3 phần và khoảng số thứ tự câu",
    dataSource: "Sinh đề xem trước thật trên DS-TSA-FULL",
  },
  {
    id: "student-storefront-tsa",
    app: "student",
    specRefs: ["R-11", "AC-53"],
    description: "Cửa hàng học viên lọc theo kỳ thi TSA",
    dataSource: "Trang /?kind=TSA với các sản phẩm DS-TSA-* công bố thật",
  },
  {
    id: "student-prepare-tsa",
    app: "student",
    specRefs: ["R-11", "AC-53"],
    description: "Màn chuẩn bị thi TSA FULL (3 phần + lưu ý đúng trọn câu và không quay lại phần)",
    dataSource: "Lượt đã mua thật của DS-TSA-FULL",
  },
  {
    id: "student-start-failure-tsa",
    app: "student",
    specRefs: ["R-11", "AC-54..AC-56"],
    description: "Thông báo không đủ nguồn khi bắt đầu đề TSA bị ngừng câu hỏi (không trừ lượt)",
    dataSource: "Đề TSA PART MATH 3 vị trí tạo thật, mua xong mới retire câu vị trí 2",
  },
  {
    id: "student-attempt-tsa-drag",
    app: "student",
    specRefs: ["R-12", "R-13", "AC-57..AC-66"],
    description: "Màn làm bài TSA Tư duy Toán học với đồng hồ theo phần và câu kéo thả (vị trí 26)",
    dataSource: "Lượt đang mở thật trên DS-TSA-FULL",
  },
  {
    id: "student-attempt-tsa-set",
    app: "student",
    specRefs: ["R-12", "AC-57..AC-60"],
    description: "Màn làm bài TSA Tư duy Đọc hiểu hiển thị đoạn ngữ liệu và các câu con của bộ",
    dataSource: "Lượt đang mở thật trên DS-TSA-PART-READING",
  },
  {
    id: "student-result-tsa",
    app: "student",
    specRefs: ["R-14", "AC-67..AC-74"],
    description: "Kết quả bài thi TSA FULL sau khi nộp đủ 3 phần",
    dataSource: "Lượt thi thật trên DS-TSA-FULL đã trả lời trắc nghiệm/Đúng-Sai và nộp xong 3 phần",
  },
  {
    id: "student-review-tsa",
    app: "student",
    specRefs: ["R-14", "AC-75..AC-79"],
    description: "Xem lại bài thi TSA FULL sau chấm tự động",
    dataSource: "Trang review của lượt thi thật trên DS-TSA-FULL",
  },
];

interface StudentSessionState {
  account: E2eAccount;
  cookies: SessionCookies;
  issuedAt: number;
}

interface TsaVisualFixtureState {
  admin: AdminApi;
  dsFullId: string;
  draftFullId: string;
  draftFullMathSectionId: string;
  draftFullReadingSectionId: string;
  draftFullHoaSectionId: string;
  draftMathCustomId: string;
  draftMathCustomSectionId: string;
  shortageExamId: string;
  shortageEntitlementId: string;
  prepareFullEntitlementId: string;
  dragAttemptId: string;
  setAttemptId: string;
  completedAttemptId: string;
  studentPrepare: StudentSessionState;
  studentPlayer: StudentSessionState;
  studentShortage: StudentSessionState;
}

test.setTimeout(360_000);

let sharedBrowser: Browser | undefined;
let state: TsaVisualFixtureState | undefined;

function getState(): TsaVisualFixtureState {
  if (!state) throw new Error("Fixture QA1 TSA visual chưa được khởi tạo");
  return state;
}

async function freshStudentCookies(browser: Browser, session: StudentSessionState): Promise<SessionCookies> {
  if (Date.now() - session.issuedAt < SESSION_MAX_AGE_MS) {
    return session.cookies;
  }
  const ctx = await browser.newContext();
  try {
    const res = await ctx.request.post(`${WEB_URL}/api/v1/auth/login`, {
      data: { identifier: session.account.username, password: ACCOUNT_PASSWORD },
    });
    expect(res.status(), `làm mới phiên học viên ${session.account.username}: ${await res.text()}`).toBe(200);
    session.cookies = await ctx.cookies();
    session.issuedAt = Date.now();
    return session.cookies;
  } finally {
    await ctx.close();
  }
}

async function openAdminCell(cell: MatrixCell): Promise<{ context: BrowserContext; page: Page }> {
  const browser = sharedBrowser;
  if (!browser) throw new Error("Browser chưa khởi tạo");
  const context = await openMatrixContext(browser, cell, ADMIN_URL);
  await loginAdmin(context, cell.lang);
  await applyMatrixCookies(context, cell, ADMIN_URL);
  const page = await context.newPage();
  return { context, page };
}

async function openStudentCell(cell: MatrixCell, session: StudentSessionState): Promise<{ context: BrowserContext; page: Page }> {
  const browser = sharedBrowser;
  if (!browser) throw new Error("Browser chưa khởi tạo");
  const cookies = await freshStudentCookies(browser, session);
  const context = await openMatrixContext(browser, cell, WEB_URL);
  await context.addCookies(cookies);
  await applyMatrixCookies(context, cell, WEB_URL);
  const page = await context.newPage();
  return { context, page };
}

async function handleOptionalTakeover(page: Page, lang: MatrixCell["lang"]): Promise<void> {
  const confirmName = lang === "en" ? "Continue here" : "Tiếp tục tại đây";
  const takeoverBtn = page.getByRole("dialog").getByRole("button", { name: confirmName, exact: true });
  try {
    await takeoverBtn.waitFor({ state: "visible", timeout: 3_000 });
    await takeoverBtn.click();
  } catch {
    // Không có hộp thoại chiếm phiên (HTTP 409) thì tiếp tục chờ giao diện làm bài.
  }
}

async function findExamIdByCode(admin: AdminApi, code: string): Promise<string> {
  const res = await admin.api.get(`${ADMIN_URL}/api/v1/admin/exams?q=${encodeURIComponent(code)}&size=20`, {
    headers: admin.headers,
  });
  expect(res.status(), `GET /exams?q=${code}: ${await res.text()}`).toBe(200);
  const payload = (await res.json()) as { items?: Array<{ id?: string; code?: string }> };
  const match = (payload.items ?? []).find((item) => item.code === code);
  if (!match?.id) throw new Error(`Không tìm thấy đề ${code} trên máy chủ`);
  return match.id;
}

async function createTsaDraft(
  admin: AdminApi,
  payload: { scope: "FULL" | "SUBJECT"; subjectCode?: string; maxScore: number; suffix: string; name: string },
): Promise<{ id: string; mathSectionId?: string; readingSectionId?: string; hoaSectionId?: string }> {
  const code = `QA1-TSA-${payload.suffix}-${RUN_ID}`.toUpperCase().slice(0, 30);
  const res = await admin.api.post(`${ADMIN_URL}/api/v1/admin/exams`, {
    headers: { ...admin.headers, "idempotency-key": randomUUID() },
    data: {
      code,
      name: payload.name,
      kind: "TSA",
      scope: payload.scope,
      ...(payload.subjectCode ? { subjectCode: payload.subjectCode } : {}),
      buildMode: "STANDARD",
      durationMinutes: null,
      maxScore: payload.maxScore,
    },
  });
  expect(res.status(), `POST /exams ${code}: ${await res.text()}`).toBe(201);
  const { id } = (await res.json()) as { id: string };
  const structure = await getStructure(admin, id);
  const sections = allSections(structure);
  return {
    id,
    mathSectionId: sections.find((s) => s.subjectCode === "TOAN")?.id,
    readingSectionId: sections.find((s) => s.subjectCode === "DOC_HIEU")?.id,
    hoaSectionId: sections.find((s) => s.subjectCode === "HOA")?.id,
  };
}

async function setupShortageTsaExam(
  browser: Browser,
  admin: AdminApi,
  studentSession: StudentSessionState,
): Promise<{ examId: string; entitlementId: string }> {
  const { api, headers } = admin;
  const leafIds: string[] = [];
  let retiredTarget: { id: string; revision: number } | undefined;

  for (const pos of [1, 2, 3]) {
    const tree = await createKnowledgeTree(admin, "TOAN", `qa1p${pos}`);
    leafIds.push(tree.leafId);

    const createQRes = await api.post(`${ADMIN_URL}/api/v1/admin/questions`, {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data: {
        type: "SINGLE_CHOICE",
        subjectCode: "TOAN",
        gradeCode: "G12",
        difficultyCode: "TH",
        points: 1,
        knowledge: [{ nodeId: tree.leafId, primary: true }],
        tagCodes: [],
        content: `<p>Câu TSA Toán QA1 vị trí ${pos} (${RUN_ID}).</p>`,
        solution: "<p>Lời giải mẫu.</p>",
        commonMistakes: [],
        attachmentIds: [],
        body: {
          type: "SINGLE_CHOICE",
          options: [
            { id: randomUUID(), content: "<p>Phương án A</p>", correct: true },
            { id: randomUUID(), content: "<p>Phương án B</p>", correct: false },
            { id: randomUUID(), content: "<p>Phương án C</p>", correct: false },
            { id: randomUUID(), content: "<p>Phương án D</p>", correct: false },
          ],
          shuffleOptions: false,
        },
        sourceCode: `QA1-VIS-P${pos}-${RUN_ID}`.slice(0, 60),
      },
    });
    expect(createQRes.status(), await createQRes.text()).toBe(201);
    const createdQ = (await createQRes.json()) as { summary: { id: string; revision: number } };

    const readyRes = await api.post(`${ADMIN_URL}/api/v1/admin/questions/${createdQ.summary.id}/ready`, {
      headers,
      data: { expectedRevision: createdQ.summary.revision },
    });
    expect(readyRes.status(), await readyRes.text()).toBe(200);
    const readySummary = (await readyRes.json()) as { id: string; revision: number };
    if (pos === 2) retiredTarget = readySummary;
  }

  if (!retiredTarget) throw new Error("Thiếu câu hỏi vị trí 2 để retire");

  const examCode = `QA1-TSA-SF-${RUN_ID}`.toUpperCase().slice(0, 30);
  const createExamRes = await api.post(`${ADMIN_URL}/api/v1/admin/exams`, {
    headers: { ...headers, "idempotency-key": randomUUID() },
    data: {
      code: examCode,
      name: `QA1 TSA Toán thiếu nguồn ${RUN_ID}`,
      kind: "TSA",
      scope: "PART",
      partCode: "MATH",
      buildMode: "STANDARD",
      durationMinutes: null,
      maxScore: 3,
    },
  });
  expect(createExamRes.status(), await createExamRes.text()).toBe(201);
  const { id: examId } = (await createExamRes.json()) as { id: string };

  const currentStructure = await getStructure(admin, examId);
  const blocks = [1, 2, 3].map((pos) => ({
    id: `pos-${pos}`,
    name: `Vị trí ${pos}`,
    questionType: "SINGLE_CHOICE",
    questionCount: 1,
    requiredPointsPerQuestion: 1,
    positionRow: true,
    topicLabel: `Chủ đề ${pos}`,
    itemShape: { optionsIn: [4] },
    matrix: {
      mode: "SEPARATE",
      unit: "COUNT",
      basis: "QUESTION",
      cells: [],
      byGrade: [{ code: "G12", value: 1 }],
      byDifficulty: [{ code: "TH", value: 1 }],
      gradeEnforcement: "REQUIRED",
      difficultyEnforcement: "REQUIRED",
    },
  }));
  const mapidRules = [1, 2, 3].map((pos, index) => ({
    id: `src-pos-${pos}`,
    type: "SOURCE",
    groupId: `pos-${pos}`,
    nodeIds: [leafIds[index]!],
  }));

  const putStructureRes = await api.put(`${ADMIN_URL}/api/v1/admin/exams/${examId}/structure`, {
    headers,
    data: {
      parts: [
        {
          id: "tsa-part-math",
          order: 1,
          name: "Tư duy Toán học",
          durationMinutes: 15,
          questionCount: 3,
          questionCountOnPaper: 3,
          questionCountRequired: 3,
          maxPoints: 3,
          participation: { mode: "ALL" },
          options: [],
          sections: [
            {
              id: "tsa-toan",
              subjectCode: "TOAN",
              questionCount: 3,
              layoutMode: "POSITION",
              mapidMode: "MATRIX",
              mapidRules,
              blocks,
            },
          ],
        },
      ],
      examQuotas: currentStructure.examQuotas ?? [],
      expectedRevision: currentStructure.revision,
    },
  });
  expect(putStructureRes.status(), await putStructureRes.text()).toBe(200);

  const getListingRes = await api.get(`${ADMIN_URL}/api/v1/admin/exams/${examId}/listing`, { headers });
  expect(getListingRes.status(), await getListingRes.text()).toBe(200);
  const listing = (await getListingRes.json()) as { revision: number; minPriceVnd?: number | null };

  const putListingRes = await api.put(`${ADMIN_URL}/api/v1/admin/exams/${examId}/listing`, {
    headers,
    data: {
      expectedRevision: listing.revision,
      summary: `Đề TSA 3 vị trí QA1 ${RUN_ID}`,
      description: `Đề TSA kiểm thử màn start-failure QA1 ${RUN_ID}`,
      listPriceVnd: Math.max(10_000, listing.minPriceVnd ?? 10_000),
      attemptsGranted: 2,
      benefitAiExplanation: false,
      benefitStrengthWeakness: false,
      benefitPractice: false,
      resultView: "SCORE_AND_ANSWERS",
    },
  });
  expect(putListingRes.status(), await putListingRes.text()).toBe(200);

  const checkRes = await api.post(`${ADMIN_URL}/api/v1/admin/exams/${examId}/check`, {
    headers,
    data: {},
    timeout: SOLVER_TIMEOUT_MS,
  });
  expect(checkRes.status(), await checkRes.text()).toBe(200);
  const checkBody = (await checkRes.json()) as CheckResult;
  expect(checkBody.status).toBe("VALID");
  const validPathIds = checkBody.paths.filter((p) => p.result === "VALID").map((p) => p.pathId);
  expect(validPathIds.length).toBeGreaterThan(0);

  const publishRes = await publishApi(admin, examId, validPathIds);
  expect(publishRes.status(), await publishRes.text()).toBe(200);

  await expect
    .poll(
      async () => (await api.get(`${WEB_URL}/api/v1/public/storefront/products/${encodeURIComponent(examCode)}`)).status(),
      { message: `chờ storefront đồng bộ ${examCode}`, timeout: 30_000, intervals: [250, 500, 1000] },
    )
    .toBe(200);

  let entitlementId = "";
  const ctx = await browser.newContext();
  try {
    await ctx.addCookies([...studentSession.cookies, { name: "thi360_locale", value: "vi", url: WEB_URL }]);
    const page = await ctx.newPage();
    const purchased = await purchaseExamViaUi(page, examCode);
    entitlementId = purchased.entitlementId;
  } finally {
    await ctx.close();
  }

  const retireRes = await api.post(`${ADMIN_URL}/api/v1/admin/questions/${retiredTarget.id}/retire`, {
    headers,
    data: { expectedRevision: retiredTarget.revision },
  });
  expect(retireRes.status(), await retireRes.text()).toBe(200);

  return { examId, entitlementId };
}

async function purchaseForStudent(
  browser: Browser,
  session: StudentSessionState,
  productCode: string,
): Promise<string> {
  const cookies = await freshStudentCookies(browser, session);
  const ctx = await browser.newContext();
  try {
    await ctx.addCookies([...cookies, { name: "thi360_locale", value: "vi", url: WEB_URL }]);
    const page = await ctx.newPage();
    const purchased = await purchaseExamViaUi(page, productCode);
    return purchased.entitlementId;
  } finally {
    await ctx.close();
  }
}

async function createCompletedAndActiveAttempts(
  browser: Browser,
  session: StudentSessionState,
  fullEntitlementId: string,
  readingEntitlementId: string,
): Promise<{ completedAttemptId: string; dragAttemptId: string; setAttemptId: string }> {
  const cookies = await freshStudentCookies(browser, session);
  const ctx = await browser.newContext();
  try {
    await ctx.addCookies([...cookies, { name: "thi360_locale", value: "vi", url: WEB_URL }]);
    const page = await ctx.newPage();

    const completedAttemptId = await startAttemptFromPrepare(page, fullEntitlementId);
    const fieldsets = page.locator("fieldset[data-attempt-question-fieldset]");
    await expect(fieldsets.first()).toBeVisible({ timeout: 25_000 });
    await answerUnitAt(page, 0);
    await answerUnitAt(page, 4);
    await waitForSavedStatus(page);

    const partsNav = page.locator('nav[aria-label="Các phần của bài thi"]');
    await page.getByRole("button", { name: "Hoàn thành phần", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Hoàn thành phần", exact: true }).click();
    await expect(partsNav.getByText("Đã hoàn thành")).toHaveCount(1, { timeout: 30_000 });
    await expect(fieldsets.first()).toBeVisible({ timeout: 30_000 });

    await answerUnitAt(page, 0);
    await waitForSavedStatus(page);
    await page.getByRole("button", { name: "Hoàn thành phần", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Hoàn thành phần", exact: true }).click();
    await expect(page.getByRole("button", { name: "Nộp bài", exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(fieldsets.first()).toBeVisible({ timeout: 30_000 });

    await answerUnitAt(page, 0);
    await waitForSavedStatus(page);
    await page.getByRole("button", { name: "Nộp bài", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Nộp bài", exact: true }).click();
    await page.waitForURL(new RegExp(`/attempts/${completedAttemptId}/result`), { timeout: 60_000 });
    await expect(page.locator('section[aria-labelledby="result-total-title"]')).toBeVisible({ timeout: 60_000 });

    const dragAttemptId = await startAttemptFromPrepare(page, fullEntitlementId);
    await expect(fieldsets.first()).toBeVisible({ timeout: 25_000 });

    const setAttemptId = await startAttemptFromPrepare(page, readingEntitlementId);
    await expect(fieldsets.first()).toBeVisible({ timeout: 25_000 });

    return { completedAttemptId, dragAttemptId, setAttemptId };
  } finally {
    await ctx.close();
  }
}

test.describe("QA1 · Ma trận hình TSA (AC-4)", () => {
  test.describe.configure({ mode: "default" });

  test.beforeAll(async () => {
    sharedBrowser = await launchMatrixBrowser();
    await ensureDsReady(sharedBrowser);

    const admin = await adminApi();
    const dsFullId = await findExamIdByCode(admin, "DS-TSA-FULL");
    const draftFull = await createTsaDraft(admin, {
      scope: "FULL",
      maxScore: 100,
      suffix: "FULL",
      name: `QA1 TSA FULL ${RUN_ID}`,
    });
    const draftMathCustom = await createTsaDraft(admin, {
      scope: "SUBJECT",
      subjectCode: "TOAN",
      maxScore: 40,
      suffix: "MATH",
      name: `QA1 TSA Math ${RUN_ID}`,
    });

    if (!draftFull.mathSectionId || !draftFull.readingSectionId || !draftFull.hoaSectionId || !draftMathCustom.mathSectionId) {
      throw new Error("Không tìm thấy đủ môn TOAN, DOC_HIEU, HOA trong mẫu TSA của máy chủ");
    }

    const prepAcc = await createVerifiedAccount("qa1-tsa-prep");
    const playAcc = await createVerifiedAccount("qa1-tsa-play");
    const shortAcc = await createVerifiedAccount("qa1-tsa-short");
    const now = Date.now();

    const studentPrepare: StudentSessionState = { ...prepAcc, issuedAt: now };
    const studentPlayer: StudentSessionState = { ...playAcc, issuedAt: now };
    const studentShortage: StudentSessionState = { ...shortAcc, issuedAt: now };

    const prepareFullEntitlementId = await purchaseForStudent(sharedBrowser, studentPrepare, "DS-TSA-FULL");
    const playerFullEntitlementId = await purchaseForStudent(sharedBrowser, studentPlayer, "DS-TSA-FULL");
    const playerReadingEntitlementId = await purchaseForStudent(sharedBrowser, studentPlayer, "DS-TSA-PART-READING");
    const { completedAttemptId, dragAttemptId, setAttemptId } = await createCompletedAndActiveAttempts(
      sharedBrowser,
      studentPlayer,
      playerFullEntitlementId,
      playerReadingEntitlementId,
    );
    const shortage = await setupShortageTsaExam(sharedBrowser, admin, studentShortage);

    state = {
      admin,
      dsFullId,
      draftFullId: draftFull.id,
      draftFullMathSectionId: draftFull.mathSectionId,
      draftFullReadingSectionId: draftFull.readingSectionId,
      draftFullHoaSectionId: draftFull.hoaSectionId,
      draftMathCustomId: draftMathCustom.id,
      draftMathCustomSectionId: draftMathCustom.mathSectionId,
      shortageExamId: shortage.examId,
      shortageEntitlementId: shortage.entitlementId,
      prepareFullEntitlementId,
      dragAttemptId,
      setAttemptId,
      completedAttemptId,
      studentPrepare,
      studentPlayer,
      studentShortage,
    };
  });

  test.afterAll(async () => {
    if (state) {
      try {
        const res = await state.admin.api.get(`${ADMIN_URL}/api/v1/admin/exams/${state.shortageExamId}`, {
          headers: state.admin.headers,
        });
        if (res.ok()) {
          const exam = (await res.json()) as { revision: number };
          await state.admin.api.post(`${ADMIN_URL}/api/v1/admin/exams/${state.shortageExamId}/discontinue`, {
            headers: { ...state.admin.headers, "idempotency-key": randomUUID() },
            data: { expectedRevision: exam.revision },
          });
        }
      } catch {
        // Dọn dẹp best-effort sau khi chạy bộ ma trận hình.
      }
      await state.admin.api.dispose();
    }
    if (sharedBrowser) {
      await sharedBrowser.close();
      sharedBrowser = undefined;
    }
  });

  const screenById = (id: string): TsaVisualScreen => {
    const found = TSA_VISUAL_SCREENS.find((screen) => screen.id === id);
    if (!found) throw new Error(`Thiếu khai báo màn hình ${id}`);
    return found;
  };

  test("01. admin-catalog-tsa: danh mục Cấu hình chung có mã TSA", async () => {
    const screen = screenById("admin-catalog-tsa");
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/catalog?group=EXAM`);
          await expect(page.locator("main").getByText("TSA", { exact: true }).first()).toBeVisible({ timeout: 25_000 });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("02. admin-step1-tsa: bước 1 tạo đề chọn kỳ TSA", async () => {
    const screen = screenById("admin-step1-tsa");
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/exams/new`);
          const kindRegex = cell.lang === "en" ? /^Exam type/ : /^Kỳ thi/;
          await page.getByRole("combobox", { name: kindRegex }).click();
          await page.getByRole("option", { name: /TSA/ }).click();
          await expect(page.getByRole("heading", { name: cell.lang === "en" ? "Summary" : "Tóm tắt" })).toBeVisible({
            timeout: 20_000,
          });
          await expect(page.locator("main").getByText("150").first()).toBeVisible();
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("03. admin-structure-math-position: Toán 40 vị trí & bảng tổng hợp", async () => {
    const screen = screenById("admin-structure-math-position");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/exams/${s.draftFullId}/structure?section=${s.draftFullMathSectionId}`);
          await expect(page.locator('[data-testid="math-position-totals"]')).toBeVisible({ timeout: 25_000 });
          await expect(page.locator("[data-form-row]").first()).toBeVisible();
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("04. admin-structure-math-custom-error: Toán phân bổ tùy chỉnh + lỗi % quá 1 chữ số thập phân", async () => {
    const screen = screenById("admin-structure-math-custom-error");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/exams/${s.draftMathCustomId}/structure?section=${s.draftMathCustomSectionId}`);
          await expect(page.locator('[data-subject-form="ROWS"]')).toBeVisible({ timeout: 25_000 });

          await page.getByRole("radio", { name: cell.lang === "en" ? "Custom allocation" : "Theo phân bổ tùy chỉnh" }).click();
          const switchDialog = page.getByRole("dialog");
          await expect(switchDialog).toBeVisible();
          await switchDialog.getByRole("button", { name: cell.lang === "en" ? "Switch" : "Chuyển cách", exact: true }).click();

          const ref = page.locator("[data-reference-block]");
          await expect(ref).toBeVisible();
          if ((await ref.getAttribute("open")) === null) {
            await ref.locator("summary").click();
          }
          await ref.locator('[data-matrix-unit="SUBJECT"]').getByRole("radio", { name: cell.lang === "en" ? "Percent" : "Tỷ lệ %" }).click();
          const unitDialog = page.getByRole("dialog");
          await expect(unitDialog).toBeVisible();
          await unitDialog.getByRole("button", { name: cell.lang === "en" ? "Change unit" : "Đổi đơn vị", exact: true }).click();

          const draft = ref.locator("[data-matrix-unit-draft]");
          await expect(draft).toBeVisible();
          const percentInput = draft.locator('[data-draft-dimension="DIFFICULTY"] input').first();
          await percentInput.fill("37.55");
          await percentInput.press("Tab");
          await expect(draft.locator('[role="alert"]').first()).toBeVisible();

          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("05. admin-structure-reading: Đọc hiểu bảng 10 vị trí câu con", async () => {
    const screen = screenById("admin-structure-reading");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/exams/${s.draftFullId}/structure?section=${s.draftFullReadingSectionId}`);
          await expect(page.locator("[data-tsa-reading-positions] tbody tr").first()).toBeVisible({ timeout: 25_000 });
          await expect(page.locator("[data-tsa-reading-totals-type]")).toBeVisible();
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("06. admin-structure-science-error: Khoa học chỉ tiêu dạng, bảng chuyên đề + lỗi số chùm", async () => {
    const screen = screenById("admin-structure-science-error");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/exams/${s.draftFullId}/structure?section=${s.draftFullHoaSectionId}`);
          await expect(page.locator("[data-tsa-answer-quotas]")).toBeVisible({ timeout: 25_000 });
          await expect(page.locator("[data-tsa-topic-matrix]")).toBeVisible();

          const setCountInput = page.locator('[data-tsa-science-row] input[data-form-field="setCount"]').first();
          await expect(setCountInput).toBeVisible();
          await setCountInput.fill("-1");
          await setCountInput.press("Tab");
          await expect(page.locator('[data-tsa-science-row] [role="alert"]').first()).toBeVisible();

          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("07. admin-step4-review: Bước 4 kiểm tra cấu hình đề DS-TSA-FULL", async () => {
    const screen = screenById("admin-step4-review");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/exams/${s.dsFullId}/review`);
          const tabName = cell.lang === "en" ? "Configuration check" : "Kiểm tra cấu hình";
          await expect(page.getByRole("tab", { name: tabName })).toBeVisible({ timeout: 25_000 });
          const activePanel = page.locator('[role="tabpanel"][data-state="active"]');
          await expect(activePanel.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 25_000 });
          await expect(activePanel.locator("table").first()).toBeVisible({ timeout: 25_000 });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("08. admin-preview-tsa: Đề xem trước 3 phần & khoảng số thứ tự câu", async () => {
    const screen = screenById("admin-preview-tsa");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openAdminCell(cell);
        try {
          await page.goto(`${ADMIN_URL}/exams/${s.dsFullId}/review`);
          await page.getByRole("tab", { name: cell.lang === "en" ? "Preview paper" : "Đề xem trước" }).click();
          const genBtn = page.getByRole("button", {
            name: cell.lang === "en"
              ? /^(?:Generate preview paper|Generate a new trial paper)$/
              : /^(?:Sinh đề xem trước|Sinh đề thử mới)$/,
          });
          await expect(genBtn).toBeVisible({ timeout: 20_000 });
          await genBtn.click();
          const partsLabel = cell.lang === "en" ? "Parts of the preview paper" : "Các phần của đề xem trước";
          await expect(page.getByRole("tablist", { name: partsLabel })).toBeVisible({ timeout: SOLVER_TIMEOUT_MS });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("09. student-storefront-tsa: Cửa hàng học viên lọc theo TSA", async () => {
    const screen = screenById("student-storefront-tsa");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openStudentCell(cell, s.studentPrepare);
        try {
          await page.goto(`${WEB_URL}/?kind=TSA`);
          await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 25_000 });
          await expect(page.locator('main a[href*="/exams/DS-TSA-"]').first()).toBeVisible({ timeout: 25_000 });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("10. student-prepare-tsa: Chuẩn bị thi TSA FULL (3 phần + 2 lưu ý)", async () => {
    const screen = screenById("student-prepare-tsa");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openStudentCell(cell, s.studentPrepare);
        try {
          await page.goto(`${WEB_URL}/prepare/${encodeURIComponent(s.prepareFullEntitlementId)}`);
          await expect(page.getByRole("button", { name: cell.lang === "en" ? "Start exam" : "Bắt đầu bài thi" })).toBeVisible({
            timeout: 25_000,
          });
          await expect(page.locator("main").getByText(/Đúng\/Sai|True\/False/).first()).toBeVisible();
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("11. student-start-failure-tsa: Không đủ nguồn câu hỏi khi bắt đầu", async () => {
    const screen = screenById("student-start-failure-tsa");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openStudentCell(cell, s.studentShortage);
        try {
          await page.goto(`${WEB_URL}/prepare/${encodeURIComponent(s.shortageEntitlementId)}`);
          const startBtn = page.getByRole("button", { name: cell.lang === "en" ? "Start exam" : "Bắt đầu bài thi" });
          await expect(startBtn).toBeVisible({ timeout: 25_000 });
          await startBtn.click();
          const alertLabel = cell.lang === "en" ? "Reason exam could not be prepared" : "Lý do chưa chuẩn bị được đề";
          await expect(page.getByRole("alert", { name: alertLabel })).toBeVisible({ timeout: 25_000 });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("12. student-attempt-tsa-drag: Màn làm bài TSA Toán câu Kéo thả & đồng hồ phần", async () => {
    const screen = screenById("student-attempt-tsa-drag");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openStudentCell(cell, s.studentPlayer);
        try {
          await page.goto(`${WEB_URL}/attempts/${encodeURIComponent(s.dragAttemptId)}`);
          await handleOptionalTakeover(page, cell.lang);
          const matchingFieldset = page
            .locator("fieldset[data-attempt-question-fieldset]")
            .filter({ has: page.locator("[data-matching-slot]") })
            .first();
          await matchingFieldset.scrollIntoViewIfNeeded({ timeout: 25_000 });
          await expect(matchingFieldset.locator("[data-matching-slot]").first()).toBeVisible({ timeout: 25_000 });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("13. student-attempt-tsa-set: Màn làm bài TSA Đọc hiểu với câu chùm", async () => {
    const screen = screenById("student-attempt-tsa-set");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openStudentCell(cell, s.studentPlayer);
        try {
          await page.goto(`${WEB_URL}/attempts/${encodeURIComponent(s.setAttemptId)}`);
          await handleOptionalTakeover(page, cell.lang);
          await expect(page.locator("fieldset[data-attempt-question-fieldset]").first()).toBeVisible({ timeout: 25_000 });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("14. student-result-tsa: Kết quả bài thi TSA FULL", async () => {
    const screen = screenById("student-result-tsa");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openStudentCell(cell, s.studentPlayer);
        try {
          await page.goto(`${WEB_URL}/attempts/${encodeURIComponent(s.completedAttemptId)}/result`);
          await expect(page.locator('section[aria-labelledby="result-total-title"]')).toBeVisible({ timeout: 25_000 });
          await expect(page.locator('section[aria-labelledby="result-subjects-title"]')).toBeVisible();
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("15. student-review-tsa: Xem lại bài thi TSA FULL", async () => {
    const screen = screenById("student-review-tsa");
    const s = getState();
    for (const cell of matrixCells()) {
      await test.step(cellLabel(cell), async () => {
        const { context, page } = await openStudentCell(cell, s.studentPlayer);
        try {
          await page.goto(`${WEB_URL}/attempts/${encodeURIComponent(s.completedAttemptId)}/review`);
          await expect(page.locator('[id^="review-item-"]').first()).toBeVisible({ timeout: 25_000 });
          await waitForSettled(page);
          await captureAndAuditTsaScreen(page, screen, cell, SHOTS_DIR);
        } finally {
          await context.close();
        }
      });
    }
  });
});
