import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getContentReferenceFixture } from "@/test/fixtures/content-reference";
import { renderWithProviders } from "@/test/render";
import r16Cases from "../../../../../../contracts/exam-structure/cases/r16-unit.json";
import { mapParts } from "../api-mapping";
import { BlockMatrixEditor } from "../components/block-matrix-editor";
import { OVER_BUDGET } from "../difficulty-budget";
import { createRawInputStore } from "../subject-forms/raw-input-store";
import { RowListForm } from "../subject-forms/row-list-form";
import { openDraft, readDraft, typeCell } from "../subject-forms/tsa/matrix-unit/draft";
import { MATRIX_UNIT_FIELD } from "../subject-forms/tsa/matrix-unit/matrix-unit-editor";
import { rowDifficultyGate } from "../subject-forms/tsa/matrix-unit/r16-gate";
import type { BlockMatrix, ExamSection } from "../types";
import { block, part as buildPart, section as buildSection } from "./subject-form-builders";
import { boot, openStructure, putCalls, sectionsOf, wireBlock, wirePart, wireSection } from "./subject-form-harness";
import { MATH_AXES, MATH_LABELS, mathReference, renderMath, TSA_RULES } from "./tsa-math-harness";
import { bootTsa, patchTsaReference, tsaTemplateWire } from "./tsa-payload-harness";

vi.mock(import("@/features/content/api"), async (importOriginal) => {
  const actual = await importOriginal();
  const getContentReference = async (locale?: "vi" | "en") => {
    const resolved = locale === "en" ? "en" : "vi";
    const reference = await getContentReferenceFixture(resolved);
    reference.grades = [
      { code: "G10", name: resolved === "en" ? "Grade 10" : "Lớp 10" },
      { code: "G11", name: resolved === "en" ? "Grade 11" : "Lớp 11" },
      { code: "G12", name: resolved === "en" ? "Grade 12" : "Lớp 12" },
      { code: "GLL", name: resolved === "en" ? "Cross-grade" : "Liên lớp" },
    ];
    reference.difficulties = [
      { code: "NB", name: resolved === "en" ? "Remembering" : "Nhận biết" },
      { code: "TH", name: resolved === "en" ? "Understanding" : "Thông hiểu" },
      { code: "VD", name: resolved === "en" ? "Applying" : "Vận dụng" },
      { code: "VDC", name: resolved === "en" ? "High-level Applying" : "Vận dụng cao" },
    ];
    return patchTsaReference(reference, resolved);
  };
  return { ...actual, getContentReference, defaultContentApiDeps: { getContentReference } };
});

const routerMock = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routerMock }));

afterEach(() => {
  routerMock.push.mockReset();
});

/** Đọc hiểu TSA là cặp duy nhất còn điểm cắm đơn vị ma trận (UNI-3060: Toán và Khoa học dùng ma trận như HSA). */
const TSA_SUBJECT_SECTION_ID = tsaTemplateWire("TSA_SUBJECT_VAN").structure!.parts![0]!.sections![0]!.id!;

function matrixOf(options: {
  unit?: "COUNT" | "PERCENT";
  grades?: Array<[string, number]>;
  difficulties?: Array<[string, number]>;
  gradeEnforcement?: "REQUIRED" | "REFERENCE";
  difficultyEnforcement?: "REQUIRED" | "REFERENCE";
} = {}): BlockMatrix {
  return {
    mode: "SEPARATE",
    unit: options.unit ?? "COUNT",
    basis: "QUESTION",
    gradeEnforcement: options.gradeEnforcement ?? "REQUIRED",
    difficultyEnforcement: options.difficultyEnforcement ?? "REQUIRED",
    cells: [],
    byGrade: (options.grades ?? []).map(([code, value]) => ({ code, value })),
    byDifficulty: (options.difficulties ?? []).map(([code, value]) => ({ code, value })),
  };
}

function readingSection(options: {
  sectionMatrix?: BlockMatrix | null;
  rowDifficulty?: Array<[string, number]>;
  questionCount?: number | null;
} = {}): ExamSection {
  return buildSection(
    "sec-van",
    "VAN",
    [
      block("b-sc", {
        name: "Một lựa chọn",
        questionType: "SINGLE_CHOICE",
        questionCount: 20,
        matrix: options.rowDifficulty
          ? matrixOf({ difficulties: options.rowDifficulty })
          : null,
      }),
      block("b-sa", { name: "Điền đáp án", questionType: "SHORT_ANSWER", questionCount: 11 }),
      block("b-tf", { name: "Đúng/Sai", questionType: "TRUE_FALSE", questionCount: 7 }),
      block("b-mc", { name: "Kéo thả", questionType: "MATCHING", questionCount: 2 }),
    ],
    {
      questionCount: options.questionCount === undefined ? 40 : options.questionCount,
      matrix: options.sectionMatrix === undefined ? matrixOf({ grades: [["G10", 6], ["G11", 15], ["G12", 19]], difficulties: [["NB", 4], ["TH", 17], ["VD", 14], ["VDC", 5]] }) : options.sectionMatrix,
    },
  );
}

/** Wrapper giống `renderMath` (form DS thật của TSA) nhưng nối `onTarget` để kiểm đổi mục tiêu ở đầu môn trong ca (f). */
function renderWithTarget(initial: ExamSection) {
  const rawInputs = createRawInputStore();
  let latest = initial;
  function Harness() {
    const [section, setSection] = useState(initial);
    latest = section;
    const partData = buildPart("p-math", [section]);
    return (
      <RowListForm
        context={{ part: partData, option: null, section, location: { partId: "p-math", optionId: null, sectionId: section.id } }}
        subjectName="Đọc hiểu"
        axes={MATH_AXES}
        labels={MATH_LABELS}
        reference={mathReference()}
        onChange={(update) => setSection(update)}
        onTarget={(target) => setSection((current) => ({ ...current, questionCount: target }))}
        examId="exam-tsa"
        examKind="TSA"
        rawInputs={rawInputs}
        rules={TSA_RULES}
        scope="SUBJECT"
      />
    );
  }
  renderWithProviders(<Harness />);
  return { section: () => latest, rawInputs };
}

function renderWithControl(initial: ExamSection) {
  const rawInputs = createRawInputStore();
  let latest = initial;
  let updateExternal: ((updater: (current: ExamSection) => ExamSection) => void) | null = null;
  function Harness() {
    const [section, setSection] = useState(initial);
    latest = section;
    updateExternal = setSection;
    const partData = buildPart("p-math", [section]);
    return (
      <RowListForm
        context={{ part: partData, option: null, section, location: { partId: "p-math", optionId: null, sectionId: section.id } }}
        subjectName="Đọc hiểu"
        axes={MATH_AXES}
        labels={MATH_LABELS}
        reference={mathReference()}
        onChange={(update) => setSection(update)}
        onTarget={(target) => setSection((current) => ({ ...current, questionCount: target }))}
        examId="exam-tsa"
        examKind="TSA"
        rawInputs={rawInputs}
        rules={TSA_RULES}
        scope="SUBJECT"
      />
    );
  }
  renderWithProviders(<Harness />);
  return {
    section: () => latest,
    rawInputs,
    setSection: (updater: (current: ExamSection) => ExamSection) => act(() => updateExternal!(updater)),
  };
}

async function openReference(user: UserEvent): Promise<HTMLElement> {
  await user.click(await screen.findByText("Phân bổ đối chiếu"));
  return document.querySelector<HTMLElement>("[data-reference-block]")!;
}

function matrixUnitContainer(scope?: HTMLElement): HTMLElement {
  const root = scope ?? document.body;
  const el = root.querySelector<HTMLElement>('[data-matrix-unit="SUBJECT"]');
  if (!el) throw new Error('Missing [data-matrix-unit="SUBJECT"]');
  return el;
}

async function openDraftByConfirm(user: UserEvent, container: HTMLElement, targetUnit: "Tỷ lệ %" | "Số câu") {
  await user.click(within(container).getByRole("radio", { name: targetUnit }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Đổi đơn vị" }));
  return container.querySelector<HTMLElement>("[data-matrix-unit-draft]")!;
}

async function fillDraftDimension(
  user: UserEvent,
  draft: HTMLElement,
  dimension: "GRADE" | "DIFFICULTY",
  entries: Array<[string, string]>,
) {
  const fieldset = draft.querySelector<HTMLElement>(`[data-draft-dimension="${dimension}"]`)!;
  const prefix = dimension === "GRADE" ? "Khối lớp" : "Độ khó";
  for (const [label, value] of entries) {
    const input = within(fieldset).getByRole("textbox", { name: new RegExp(`^${prefix} ${label},`) });
    await user.clear(input);
    if (value !== "") await user.type(input, value);
  }
}

/** Môn Đọc hiểu của mẫu (20 câu) có ma trận môn theo số câu: lớp 3/7/10, độ khó 2/8/7/3. */
function readingWithMatrix(): NonNullable<Parameters<typeof bootTsa>[0]>["parts"] {
  const parts = structuredClone(tsaTemplateWire("TSA_SUBJECT_VAN").structure!.parts!) as never as Array<{ sections: Array<Record<string, unknown>> }>;
  parts[0]!.sections[0]!.matrix = matrixOf({ grades: [["G10", 3], ["G11", 7], ["G12", 10]], difficulties: [["NB", 2], ["TH", 8], ["VD", 7], ["VDC", 3]] });
  return parts as never;
}

describe("AC-4: Vùng soạn đơn vị ma trận TSA (KIND_PANELS thật)", () => {
  it("(a) trên màn DS của Đọc hiểu TSA chỉ có một điều khiển đổi đơn vị của ma trận môn qua điểm cắm tsa/matrix-unit", async () => {
    const user = userEvent.setup();
    bootTsa({ templateCode: "TSA_SUBJECT_VAN", parts: readingWithMatrix() });
    openStructure(`?section=${TSA_SUBJECT_SECTION_ID}`);

    const reference = await openReference(user);
    expect(within(reference).queryByRole("group", { name: "Đơn vị nhập" })).toBeNull();
    const subjectControls = reference.querySelectorAll('[data-matrix-unit="SUBJECT"]');
    expect(subjectControls).toHaveLength(1);
    expect(within(subjectControls[0] as HTMLElement).getByRole("group", { name: "Đơn vị của Khối lớp và Độ khó" })).toBeInTheDocument();
  });

  it("(b) TSA AC 102: Hủy ở hộp xác nhận giữ số cũ; đồng ý mở vùng trống, hiện số quy đổi trước Áp dụng, Áp dụng và lưu PUT giữ tỷ lệ", async () => {
    const user = userEvent.setup();
    const { server } = bootTsa({ templateCode: "TSA_SUBJECT_VAN", parts: readingWithMatrix() });
    openStructure(`?section=${TSA_SUBJECT_SECTION_ID}`);

    const reference = await openReference(user);
    const subjectUnit = matrixUnitContainer(reference);

    await user.click(within(subjectUnit).getByRole("radio", { name: "Tỷ lệ %" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("xóa số đã nhập của Khối lớp và Độ khó");
    await user.click(within(dialog).getByRole("button", { name: "Hủy" }));
    expect(subjectUnit.querySelector("[data-matrix-unit-draft]")).toBeNull();
    expect(within(reference).getByRole("textbox", { name: "Khối lớp: Lớp 10, số câu" })).toHaveValue("3");
    expect(within(reference).getByRole("textbox", { name: "Độ khó: Thông hiểu, số câu" })).toHaveValue("8");

    const draft = await openDraftByConfirm(user, subjectUnit, "Tỷ lệ %");
    expect(within(draft).getByTestId("matrix-unit-denominator")).toHaveTextContent("Mẫu số 20 câu");
    for (const input of within(draft).getAllByRole("textbox")) expect(input).toHaveValue("");

    await fillDraftDimension(user, draft, "GRADE", [
      ["Lớp 10", "15"],
      ["Lớp 11", "35,0"],
      ["Lớp 12", "50.0"],
    ]);
    await fillDraftDimension(user, draft, "DIFFICULTY", [
      ["Nhận biết", "10"],
      ["Thông hiểu", "40"],
      ["Vận dụng", "35"],
      ["Vận dụng cao", "15"],
    ]);

    const gradeFieldset = draft.querySelector<HTMLElement>('[data-draft-dimension="GRADE"]')!;
    const difficultyFieldset = draft.querySelector<HTMLElement>('[data-draft-dimension="DIFFICULTY"]')!;
    expect(within(gradeFieldset).getAllByTestId("matrix-unit-converted").map((el) => el.textContent)).toEqual([
      "= 3 câu",
      "= 7 câu",
      "= 10 câu",
      "—",
    ]);
    expect(within(difficultyFieldset).getAllByTestId("matrix-unit-converted").map((el) => el.textContent)).toEqual([
      "= 2 câu",
      "= 8 câu",
      "= 7 câu",
      "= 3 câu",
    ]);
    // Trước khi Áp dụng, ma trận trong bản đang soạn vẫn giữ nguyên đơn vị Số câu.
    expect(within(reference).getByRole("textbox", { name: "Khối lớp: Lớp 10, số câu" })).toHaveValue("3");

    await user.click(within(draft).getByRole("button", { name: "Áp dụng" }));
    expect(subjectUnit.querySelector("[data-matrix-unit-draft]")).toBeNull();
    expect(within(reference).getByRole("textbox", { name: "Khối lớp: Lớp 11, tỷ lệ" })).toHaveValue("35");
    expect(within(reference).getByRole("textbox", { name: "Độ khó: Thông hiểu, tỷ lệ" })).toHaveValue("40");

    await user.click(screen.getByRole("button", { name: "Tiếp tục: Thiết lập điểm" }));
    await waitFor(() => expect(putCalls(server)).toHaveLength(1));
    const savedSection = sectionsOf(putCalls(server)[0]!.body)[TSA_SUBJECT_SECTION_ID] as { matrix: BlockMatrix };
    expect(savedSection.matrix.unit).toBe("PERCENT");
    expect(savedSection.matrix.byGrade).toEqual([
      { code: "G10", value: 15 },
      { code: "G11", value: 35 },
      { code: "G12", value: 50 },
    ]);
    expect(savedSection.matrix.byDifficulty).toEqual([
      { code: "NB", value: 10 },
      { code: "TH", value: 40 },
      { code: "VD", value: 35 },
      { code: "VDC", value: 15 },
    ]);
  });

  it("(c) TSA AC 107: vùng trống tắt Áp dụng và báo R-16; TH 4 < 5 tắt và Hủy giữ số cũ; ngược chiều; sửa dần; 100 % VD báo trần 0", async () => {
    const user = userEvent.setup();
    const { section } = renderMath(readingSection({ rowDifficulty: [["TH", 5]] }));
    const reference = await openReference(user);
    const subjectUnit = matrixUnitContainer(reference);

    // Vế 1: vùng trống -> trần TH = 0 < 5 -> tắt Áp dụng, lỗi trỏ dòng Một lựa chọn mức Thông hiểu, bản đang soạn giữ 17.
    let draft = await openDraftByConfirm(user, subjectUnit, "Tỷ lệ %");
    expect(within(draft).getByRole("button", { name: "Áp dụng" })).toBeDisabled();
    expect(within(draft).getByTestId("matrix-unit-breaches")).toHaveTextContent(
      "Thông hiểu: các dòng đã chia 5, trần của môn 0 (Một lựa chọn)",
    );
    expect(section().matrix?.byDifficulty.find((d) => d.code === "TH")?.value).toBe(17);

    // Vế 2: 25/10/52,5/12,5 -> TH quy đổi 4 < 5 -> tắt Áp dụng; bấm Hủy đóng vùng giữ số cũ.
    await fillDraftDimension(user, draft, "GRADE", [
      ["Lớp 10", "15"],
      ["Lớp 11", "37,5"],
      ["Lớp 12", "47,5"],
    ]);
    await fillDraftDimension(user, draft, "DIFFICULTY", [
      ["Nhận biết", "25"],
      ["Thông hiểu", "10"],
      ["Vận dụng", "52,5"],
      ["Vận dụng cao", "12,5"],
    ]);
    expect(within(draft).getByTestId("matrix-unit-breaches")).toHaveTextContent(
      "Thông hiểu: các dòng đã chia 5, trần của môn 4 (Một lựa chọn)",
    );
    expect(within(draft).getByRole("button", { name: "Áp dụng" })).toBeDisabled();

    await user.click(within(draft).getByRole("button", { name: "Hủy" }));
    expect(subjectUnit.querySelector("[data-matrix-unit-draft]")).toBeNull();
    expect(section().matrix?.unit).toBe("COUNT");
    expect(section().matrix?.byDifficulty.find((d) => d.code === "TH")?.value).toBe(17);

    // Vế 3: 10/42,5/35/12,5 -> TH = 17 >= 5 -> Áp dụng được.
    draft = await openDraftByConfirm(user, subjectUnit, "Tỷ lệ %");
    await fillDraftDimension(user, draft, "GRADE", [
      ["Lớp 10", "15"],
      ["Lớp 11", "37,5"],
      ["Lớp 12", "47,5"],
    ]);
    await fillDraftDimension(user, draft, "DIFFICULTY", [
      ["Nhận biết", "10"],
      ["Thông hiểu", "42,5"],
      ["Vận dụng", "35"],
      ["Vận dụng cao", "12,5"],
    ]);
    expect(within(draft).queryByTestId("matrix-unit-breaches")).toBeNull();
    await user.click(within(draft).getByRole("button", { name: "Áp dụng" }));
    expect(section().matrix?.unit).toBe("PERCENT");
    expect(section().matrix?.byDifficulty.find((d) => d.code === "TH")?.value).toBe(42.5);
  });

  it("(c-tiếp) TSA AC 107: chiều ngược (% không khai độ khó -> số); sửa dần dữ liệu đã lệch; ca riêng 100 % Vận dụng", async () => {
    const user = userEvent.setup();
    // Vế 4 (chiều ngược): lớp theo %, chưa khai độ khó, dòng chia TH 5 -> sang COUNT nhập lớp 6/15/19, vẫn không khai độ khó -> Áp dụng được.
    const reverseRender = renderMath(
      readingSection({
        sectionMatrix: matrixOf({ unit: "PERCENT", grades: [["G10", 15], ["G11", 37.5], ["G12", 47.5]] }),
        rowDifficulty: [["TH", 5]],
      }),
    );
    let reference = await openReference(user);
    let subjectUnit = matrixUnitContainer(reference);
    let draft = await openDraftByConfirm(user, subjectUnit, "Số câu");
    await fillDraftDimension(user, draft, "GRADE", [
      ["Lớp 10", "6"],
      ["Lớp 11", "15"],
      ["Lớp 12", "19"],
    ]);
    expect(within(draft).queryByTestId("matrix-unit-breaches")).toBeNull();
    const reverseApply = within(draft).getByRole("button", { name: "Áp dụng" });
    expect(reverseApply).toBeEnabled();
    await user.click(reverseApply);
    expect(reverseRender.section().matrix?.unit).toBe("COUNT");
    expect(reverseRender.section().matrix?.byDifficulty).toEqual([]);
    cleanup();

    // Vế 5 (sửa dần dữ liệu đã lệch): trần TH 3, dòng đã chia TH 5 -> TH 2 tắt (vượt tăng), TH 4 bật (vượt giảm).
    const gradualRender = renderMath(
      readingSection({
        sectionMatrix: matrixOf({ grades: [["G10", 6], ["G11", 15], ["G12", 19]], difficulties: [["NB", 4], ["TH", 3], ["VD", 28], ["VDC", 5]] }),
        rowDifficulty: [["TH", 5]],
      }),
    );
    reference = await openReference(user);
    subjectUnit = matrixUnitContainer(reference);
    draft = await openDraftByConfirm(user, subjectUnit, "Tỷ lệ %");
    await fillDraftDimension(user, draft, "GRADE", [
      ["Lớp 10", "15"],
      ["Lớp 11", "37,5"],
      ["Lớp 12", "47,5"],
    ]);
    await fillDraftDimension(user, draft, "DIFFICULTY", [
      ["Nhận biết", "10"],
      ["Thông hiểu", "5"],
      ["Vận dụng", "72,5"],
      ["Vận dụng cao", "12,5"],
    ]);
    expect(within(draft).getByTestId("matrix-unit-breaches")).toHaveTextContent(
      "Thông hiểu: các dòng đã chia 5, trần của môn 2 (Một lựa chọn)",
    );
    expect(within(draft).getByRole("button", { name: "Áp dụng" })).toBeDisabled();

    await fillDraftDimension(user, draft, "DIFFICULTY", [
      ["Thông hiểu", "10"],
      ["Vận dụng", "67,5"],
    ]);
    expect(within(draft).queryByTestId("matrix-unit-breaches")).toBeNull();
    await user.click(within(draft).getByRole("button", { name: "Áp dụng" }));
    expect(gradualRender.section().matrix?.unit).toBe("PERCENT");
    expect(gradualRender.section().matrix?.byDifficulty.find((d) => d.code === "TH")?.value).toBe(10);
    cleanup();

    // Vế 6 (ca riêng): lớp theo số, chưa khai độ khó, dòng TH 5 -> sang % nhập lớp 100 % và VD 100 % -> phân đủ 40 câu nên trần TH = 0 -> tắt Áp dụng.
    renderMath(
      readingSection({
        sectionMatrix: matrixOf({ grades: [["G10", 6], ["G11", 15], ["G12", 19]] }),
        rowDifficulty: [["TH", 5]],
      }),
    );
    reference = await openReference(user);
    subjectUnit = matrixUnitContainer(reference);
    draft = await openDraftByConfirm(user, subjectUnit, "Tỷ lệ %");
    await fillDraftDimension(user, draft, "GRADE", [
      ["Lớp 10", "15"],
      ["Lớp 11", "37,5"],
      ["Lớp 12", "47,5"],
    ]);
    await fillDraftDimension(user, draft, "DIFFICULTY", [["Vận dụng", "100"]]);
    expect(within(draft).getByTestId("matrix-unit-breaches")).toHaveTextContent(
      "Thông hiểu: các dòng đã chia 5, trần của môn 0 (Một lựa chọn)",
    );
    expect(within(draft).getByRole("button", { name: "Áp dụng" })).toBeDisabled();
  });

  describe("(d) mọi ca contracts/exam-structure/cases/r16-unit.json qua mapParts và rowDifficultyGate", () => {
    it("đủ 31 ca và có ca đối chứng BCA", () => {
      expect(r16Cases.cases).toHaveLength(31);
      expect(r16Cases.cases.some((item) => item.kind === "BCA")).toBe(true);
    });

    it.each(r16Cases.cases)("$name", (testCase) => {
      const stored = testCase.stored ? mapParts(testCase.stored.parts as never) : null;
      const sent = mapParts(testCase.sent.parts as never);
      const breaches = testCase.kind === "TSA" ? rowDifficultyGate(stored, sent) : [];
      if (testCase.result === "accept") {
        expect(breaches).toEqual([]);
      } else {
        expect(breaches.length).toBeGreaterThan(0);
        const expectedSectionId = (testCase.result as { target: { sectionId: string } }).target.sectionId;
        expect(breaches.some((breach) => breach.sectionId === expectedSectionId)).toBe(true);
      }
    });
  });

  it("(f) bấm Áp dụng ngay sau khi đổi mục tiêu ở đầu môn: số quy đổi và kết luận R-16 dùng mục tiêu mới", async () => {
    const user = userEvent.setup();
    const { section } = renderWithTarget(readingSection({ rowDifficulty: [["TH", 5]] }));
    const reference = await openReference(user);
    const subjectUnit = matrixUnitContainer(reference);

    const draft = await openDraftByConfirm(user, subjectUnit, "Tỷ lệ %");
    await fillDraftDimension(user, draft, "GRADE", [
      ["Lớp 10", "15"],
      ["Lớp 11", "37,5"],
      ["Lớp 12", "47,5"],
    ]);
    await fillDraftDimension(user, draft, "DIFFICULTY", [
      ["Nhận biết", "10"],
      ["Thông hiểu", "42,5"],
      ["Vận dụng", "35"],
      ["Vận dụng cao", "12,5"],
    ]);
    expect(within(draft).getByRole("button", { name: "Áp dụng" })).toBeEnabled();

    // Đổi mục tiêu sang 10 -> TH quy thành 4 < 5 của dòng -> chặn R-16 ngay trước khi Áp dụng.
    const targetInput = screen.getByTestId("subject-target-input");
    await user.clear(targetInput);
    await user.type(targetInput, "10");
    expect(within(draft).getByTestId("matrix-unit-denominator")).toHaveTextContent("Mẫu số 10 câu");
    expect(within(draft).getByTestId("matrix-unit-breaches")).toHaveTextContent(
      "Thông hiểu: các dòng đã chia 5, trần của môn 4 (Một lựa chọn)",
    );
    expect(within(draft).getByRole("button", { name: "Áp dụng" })).toBeDisabled();

    // Đổi mục tiêu sang 30 -> quy ra 3/13/10/4 (TH 13 >= 5) -> Áp dụng được và giữ số quy đổi 3/13/10/4.
    await user.clear(targetInput);
    await user.type(targetInput, "30");
    expect(within(draft).getByTestId("matrix-unit-denominator")).toHaveTextContent("Mẫu số 30 câu");
    const difficultyFieldset = draft.querySelector<HTMLElement>('[data-draft-dimension="DIFFICULTY"]')!;
    expect(within(difficultyFieldset).getAllByTestId("matrix-unit-converted").map((el) => el.textContent)).toEqual([
      "= 3 câu",
      "= 13 câu",
      "= 10 câu",
      "= 4 câu",
    ]);
    expect(within(draft).queryByTestId("matrix-unit-breaches")).toBeNull();
    await user.click(within(draft).getByRole("button", { name: "Áp dụng" }));

    expect(section().questionCount).toBe(30);
    expect(section().matrix?.unit).toBe("PERCENT");
    const diffSection = reference.querySelector<HTMLElement>('[data-reference-dimension="DIFFICULTY"]')!;
    expect(diffSection).toHaveTextContent("3 câu");
    expect(diffSection).toHaveTextContent("13 câu");
    expect(diffSection).toHaveTextContent("10 câu");
    expect(diffSection).toHaveTextContent("4 câu");
  });

  it("(g) 37,55 ở ô ma trận môn TSA (vùng soạn và ma trận đã theo %) báo lỗi; BCA vẫn nhận hai chữ số thập phân", async () => {
    const user = userEvent.setup();
    renderMath(readingSection());
    const refDraft = await openReference(user);
    const draftPercent = await openDraftByConfirm(user, matrixUnitContainer(refDraft), "Tỷ lệ %");
    await fillDraftDimension(user, draftPercent, "GRADE", [["Lớp 11", "37,55"]]);
    const draftAlert = within(draftPercent).getByRole("alert");
    expect(draftAlert).toHaveTextContent("Tỷ lệ chỉ nhận tối đa một chữ số thập phân.");
    const draftGrade11 = within(draftPercent).getByRole("textbox", { name: /^Khối lớp Lớp 11,/ });
    expect(draftAlert.id).toBeTruthy();
    expect(draftGrade11.getAttribute("aria-describedby")).toContain(draftAlert.id);
    expect(within(draftPercent).getByRole("button", { name: "Áp dụng" })).toBeDisabled();
    await user.click(within(draftPercent).getByRole("button", { name: "Hủy" }));
    cleanup();

    // Kiểm 37,55 ở ô ma trận môn TSA đã theo % (ReferenceBlock):
    renderMath(
      readingSection({
        sectionMatrix: matrixOf({ unit: "PERCENT", grades: [["G10", 15], ["G11", 37.5], ["G12", 47.5]], difficulties: [["NB", 10], ["TH", 42.5], ["VD", 35], ["VDC", 12.5]] }),
      }),
    );
    const ref3 = await openReference(user);
    const subjectGrade11 = within(ref3).getByRole("textbox", { name: "Khối lớp: Lớp 11, tỷ lệ" });
    await user.clear(subjectGrade11);
    await user.type(subjectGrade11, "37,55");
    expect(ref3.querySelector("[data-percent-decimals-error]")).toHaveTextContent("Tỷ lệ chỉ nhận tối đa 1 chữ số thập phân.");
    expect(subjectGrade11).toHaveAttribute("aria-invalid", "true");
    cleanup();

    // Đối chứng BCA (order='axes'): hai chữ số thập phân 37,55 vẫn nhận và không hiện lỗi.
    let bcaMatrix = matrixOf({
      unit: "PERCENT",
      grades: [["G10", 15], ["G11", 37.5], ["G12", 47.5]],
      difficulties: [["NB", 10], ["TH", 42.5], ["VD", 35], ["VDC", 12.5]],
    });
    function BcaHarness() {
      const [matrix, setMatrix] = useState(bcaMatrix);
      bcaMatrix = matrix;
      return (
        <BlockMatrixEditor
          block={{ ...block("bca-b1", { questionCount: 40, matrix }), matrix, questionCount: 40 }}
          axes={MATH_AXES}
          labels={MATH_LABELS}
          competencies={[]}
          onChange={setMatrix}
          available={undefined}
          availableState="loading"
        />
      );
    }
    renderWithProviders(<BcaHarness />);
    const bcaCell = screen.getByRole("textbox", { name: "Lớp 11 · tỷ lệ phần trăm" });
    const bcaDescribedByBefore = bcaCell.getAttribute("aria-describedby");
    await user.clear(bcaCell);
    await user.type(bcaCell, "37,55");
    expect(bcaCell).toHaveValue("37,55");
    expect(bcaCell).not.toHaveAttribute("aria-invalid");
    expect(document.querySelector("[data-tenth-error]")).toBeNull();
    expect(bcaCell.getAttribute("aria-describedby")).toBe(bcaDescribedByBefore);
    expect(bcaMatrix.byGrade.find((item) => item.code === "G11")?.value).toBe(37.55);
  });

  it("(h) bài BCA và V-SAT trên cùng màn cấu trúc vẫn đổi đơn vị theo công tắc inline cũ, không hộp xác nhận hay vùng soạn", async () => {
    const user = userEvent.setup();
    const bcaParts = [
      wirePart([
        wireSection(
          "sec-bca-toan",
          "TOAN",
          [wireBlock("bca-b1", { name: "Trắc nghiệm", questionCount: 40, tagCodes: ["MD"] })],
          {
            questionCount: 40,
            matrix: matrixOf({
              unit: "COUNT",
              grades: [["G10", 6], ["G11", 15], ["G12", 19]],
              difficulties: [["NB", 4], ["TH", 17], ["VD", 14], ["VDC", 5]],
            }),
          },
        ),
      ]),
    ];
    boot({ kind: "BCA", parts: bcaParts });
    const bcaView = openStructure("?section=sec-bca-toan");

    const unitGroup = await screen.findByRole("group", { name: "Nhập theo" });
    expect(document.querySelector("[data-matrix-unit]")).toBeNull();
    await user.click(within(unitGroup).getByRole("radio", { name: "Tỷ lệ %" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector("[data-matrix-unit-draft]")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Lớp 10 · tỷ lệ phần trăm" })).toHaveValue("15");
    bcaView.unmount();

    const sp2eParts = [
      wirePart([
        wireSection(
          "sec-sp2e-ly",
          "LY",
          [wireBlock("sp2e-b1", { name: "Trắc nghiệm", questionCount: 40 })],
          {
            questionCount: 40,
            matrix: matrixOf({
              unit: "COUNT",
              grades: [["G10", 6], ["G11", 15], ["G12", 19]],
              difficulties: [["NB", 4], ["TH", 17], ["VD", 14], ["VDC", 5]],
            }),
          },
        ),
      ]),
    ];
    // V-SAT còn công tắc inline và khối lớp; SP2E bỏ nhập tỷ lệ (uniworkos 1760), V-ACT Tiếng Anh ẩn khối lớp (uniworkos 1766).
    boot({ kind: "VSAT", parts: sp2eParts });
    openStructure("?section=sec-sp2e-ly");
    const reference = await openReference(user);
    expect(reference.querySelector("[data-matrix-unit]")).toBeNull();
    const inlineGroup = within(reference).getByRole("group", { name: "Đơn vị nhập" });
    await user.click(within(inlineGroup).getByRole("radio", { name: "Tỷ lệ" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(reference.querySelector("[data-matrix-unit-draft]")).toBeNull();
    expect(within(reference).getByRole("textbox", { name: "Khối lớp: Lớp 10, tỷ lệ" })).toHaveValue("15");
    expect(within(reference).getByRole("textbox", { name: "Khối lớp: Lớp 11, tỷ lệ" })).toHaveValue("38");
    expect(within(reference).getByRole("textbox", { name: "Khối lớp: Lớp 12, tỷ lệ" })).toHaveValue("47");
  });

  describe("R1-4: khóa công tắc và tắt Áp dụng khi mẫu số null hoặc <= 0", () => {
    it("readDraft trả canApply=false khi mẫu số môn là null hoặc 0", () => {
      const sec = readingSection({ rowDifficulty: [["TH", 5]] });
      let subjectDraft = openDraft(sec);
      subjectDraft = typeCell(subjectDraft, "GRADE", "G10", "15");
      subjectDraft = typeCell(subjectDraft, "GRADE", "G11", "37.5");
      subjectDraft = typeCell(subjectDraft, "GRADE", "G12", "47.5");
      subjectDraft = typeCell(subjectDraft, "DIFFICULTY", "NB", "10");
      subjectDraft = typeCell(subjectDraft, "DIFFICULTY", "TH", "42.5");
      subjectDraft = typeCell(subjectDraft, "DIFFICULTY", "VD", "35");
      subjectDraft = typeCell(subjectDraft, "DIFFICULTY", "VDC", "12.5");

      expect(readDraft(subjectDraft, sec, 40, MATH_AXES).canApply).toBe(true);
      expect(readDraft(subjectDraft, sec, null, MATH_AXES).canApply).toBe(false);
      expect(readDraft(subjectDraft, sec, 0, MATH_AXES).canApply).toBe(false);

    });

    it("mẫu số môn null hoặc 0 khóa công tắc đơn vị; xóa trắng hay gõ 0 mục tiêu khi vùng soạn đang mở tắt Áp dụng ngay", async () => {
      const user = userEvent.setup();
      renderWithTarget(readingSection({ questionCount: null }));
      let ref = await openReference(user);
      for (const radio of within(matrixUnitContainer(ref)).getAllByRole("radio")) {
        expect(radio).toBeDisabled();
      }
      cleanup();

      renderWithTarget(readingSection({ questionCount: 0 }));
      ref = await openReference(user);
      for (const radio of within(matrixUnitContainer(ref)).getAllByRole("radio")) {
        expect(radio).toBeDisabled();
      }
      cleanup();

      renderWithTarget(readingSection({ questionCount: 40 }));
      ref = await openReference(user);
      const draft = await openDraftByConfirm(user, matrixUnitContainer(ref), "Tỷ lệ %");
      await fillDraftDimension(user, draft, "GRADE", [
        ["Lớp 10", "15"],
        ["Lớp 11", "37,5"],
        ["Lớp 12", "47,5"],
      ]);
      await fillDraftDimension(user, draft, "DIFFICULTY", [
        ["Nhận biết", "10"],
        ["Thông hiểu", "42,5"],
        ["Vận dụng", "35"],
        ["Vận dụng cao", "12,5"],
      ]);
      const applyButton = within(draft).getByRole("button", { name: "Áp dụng" });
      expect(applyButton).toBeEnabled();

      const targetInput = screen.getByTestId("subject-target-input");
      await user.clear(targetInput);
      expect(within(draft).getByTestId("matrix-unit-denominator")).toHaveTextContent("Chưa có mẫu số");
      expect(applyButton).toBeDisabled();

      await user.type(targetInput, "0");
      expect(within(draft).getByTestId("matrix-unit-denominator")).toHaveTextContent("Chưa có mẫu số");
      expect(applyButton).toBeDisabled();

      await user.clear(targetInput);
      await user.type(targetInput, "40");
      expect(within(draft).getByTestId("matrix-unit-denominator")).toHaveTextContent("Mẫu số 40 câu");
      expect(applyButton).toBeEnabled();
    });

  });

  describe("R1-3 phần 2 & 3: dọn OVER_BUDGET khi Áp dụng và tự đóng vùng soạn khi xóa ma trận", () => {
    it("Áp dụng ở ma trận môn xóa OVER_BUDGET cũ và giữ nguyên tỷ lệ vừa Áp dụng", async () => {
      const user = userEvent.setup();
      const { section, rawInputs } = renderMath(readingSection({ rowDifficulty: [["TH", 5]] }));
      const ref = await openReference(user);

      const subjectThInput = within(ref).getByRole("textbox", { name: "Độ khó: Thông hiểu, số câu" });
      await user.clear(subjectThInput);
      await user.type(subjectThInput, "3");
      expect(rawInputs.list().some((entry) => entry.blockId === null && entry.code === OVER_BUDGET)).toBe(true);

      const draft = await openDraftByConfirm(user, matrixUnitContainer(ref), "Tỷ lệ %");
      await fillDraftDimension(user, draft, "GRADE", [
        ["Lớp 10", "15"],
        ["Lớp 11", "37,5"],
        ["Lớp 12", "47,5"],
      ]);
      await fillDraftDimension(user, draft, "DIFFICULTY", [
        ["Nhận biết", "10"],
        ["Thông hiểu", "17"],
        ["Vận dụng", "60"],
        ["Vận dụng cao", "13"],
      ]);
      await user.click(within(draft).getByRole("button", { name: "Áp dụng" }));

      expect(rawInputs.list().filter((entry) => entry.blockId === null && entry.code === OVER_BUDGET)).toEqual([]);
      expect(section().matrix?.unit).toBe("PERCENT");
      expect(section().matrix?.byDifficulty.find((item) => item.code === "TH")?.value).toBe(17);
    });

    it("vùng soạn ma trận môn tự đóng và dọn MATRIX_UNIT khi ma trận thành null (môn vốn null vẫn mở được)", async () => {
      const user = userEvent.setup();
      let ref: HTMLElement;
      const customControl = renderWithControl(readingSection());
      ref = await openReference(user);
      await openDraftByConfirm(user, matrixUnitContainer(ref), "Tỷ lệ %");
      expect(customControl.rawInputs.get("sec-van", null, MATRIX_UNIT_FIELD)).not.toBeNull();

      customControl.setSection((current) => ({ ...current, matrix: null }));
      await waitFor(() => expect(ref.querySelector("[data-matrix-unit-draft]")).toBeNull());
      expect(customControl.rawInputs.get("sec-van", null, MATRIX_UNIT_FIELD)).toBeNull();
      cleanup();

      renderWithControl(readingSection({ sectionMatrix: null }));
      ref = await openReference(user);
      const nullStartDraft = await openDraftByConfirm(user, matrixUnitContainer(ref), "Tỷ lệ %");
      expect(nullStartDraft).toBeInTheDocument();
    });
  });
});
