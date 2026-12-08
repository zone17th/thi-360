import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { newBlock } from "../components/exam-structure-draft";
import { newLiteratureRow } from "../literature-rows";
import { addMatrixBlock, resetMatrixSectionBlocks, resolveMatrixDefaultSnapshot } from "../subject-forms/matrix-form-model";
import { conditionSummary, modePatch, writeRow } from "../subject-forms/row-list-model";
import { duplicateFullRow, newFullRow } from "../subject-forms/row-operations";
import { splitBlock } from "../subject-forms/row-split";
import type { ExamPart, ExamTemplate } from "../types";
import { block, section, setBlock } from "./subject-form-builders";
import { boot, openStructure, wireBlock, wirePart, wireSection } from "./subject-form-harness";

vi.mock(import("@/features/content/api"), async (importOriginal) => {
  const actual = await importOriginal();
  const { getContentReferenceFixture: getContentReference } = await import("@/test/fixtures/content-reference");
  return { ...actual, getContentReference, defaultContentApiDeps: { getContentReference } };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

/** UNI-1759: mọi chỗ sinh dòng mới, tách, nhân bản, đổi Câu đơn ↔ Câu chùm, áp "Mặc định của môn" đều không gắn sẵn điều kiện. */
describe("UNI-1759: không mặc định gắn điều kiện cho mọi chỗ sinh dòng", () => {
  it("newLiteratureRow, newFullRow, newBlock không mang nhãn, độ khó, khối lớp, MAPID", () => {
    const conditioned = section("sec", "VAN", [
      block("r1", {
        questionCount: 5,
        requiredPointsPerQuestion: 1,
        tagCodes: ["VAN_THO"],
        knowledgeScope: { nodeIds: ["n1"] },
        matrix: { mode: "SEPARATE", unit: "COUNT", cells: [], byGrade: [{ code: "G12", value: 5 }], byDifficulty: [{ code: "NB", value: 5 }] },
      }),
    ]);

    for (const row of [
      newLiteratureRow(conditioned, "Dòng mới", false),
      newLiteratureRow(conditioned, "Dòng mới plain", true),
      newFullRow(conditioned, "Dòng FULL", null),
      newBlock("Nhóm mới"),
    ]) {
      expect(row.tagCodes).toEqual([]);
      expect(row.knowledgeScope).toBeNull();
      expect(row.matrix).toBeNull();
      expect(row.slots).toBeUndefined();
      expect(row.topicQuotas).toBeUndefined();
      expect(conditionSummary(row)).toEqual([]);
    }
  });

  it("splitBlock và duplicateFullRow không tự gắn điều kiện từ dòng cha", () => {
    const parent = setBlock("s1", 4, 5, {
      name: "Đọc hiểu",
      tagCodes: ["ANH_DOC_HIEU_2"],
      knowledgeScope: { nodeIds: ["n1"] },
      matrix: { mode: "SEPARATE", unit: "COUNT", cells: [], byGrade: [], byDifficulty: [{ code: "NB", value: 10 }] },
      slots: [{ index: 1, tagCodes: ["VAN_THO"] }],
      childConditions: [
        { from: 1, to: 2, nodeIds: ["n-pos"], answerType: "TRUE_FALSE", difficultyCode: "TH" },
        { from: 3, to: 5, nodeIds: ["n-only"], difficultyCode: "VD" },
      ],
    });
    const sec = section("sec", "ANH", [parent], {
      mapidMode: "MATRIX",
      mapidRules: [{ id: "rule-1", type: "SOURCE", groupId: "s1", nodeIds: ["n1"] }],
    });

    for (const child of splitBlock(parent, [2, 2])) {
      expect(child.tagCodes).toEqual([]);
      expect(child.knowledgeScope).toBeNull();
      expect(child.matrix).toBeNull();
      expect(child.slots).toBeUndefined();
      expect(conditionSummary(child)).toEqual([]);
    }

    const dup = duplicateFullRow(sec, "s1", (name) => `${name} (bản sao)`)!;
    expect(dup.copy.tagCodes).toEqual([]);
    expect(dup.copy.knowledgeScope).toBeNull();
    expect(dup.copy.matrix).toBeNull();
    expect(dup.copy.slots).toBeUndefined();
    expect(dup.copy.topicQuotas).toBeUndefined();
    // Chỉ giữ điều kiện định dạng câu con, xóa MAPID nodeIds và độ khó difficultyCode.
    expect(dup.copy.childConditions).toEqual([{ from: 1, to: 2, nodeIds: [], answerType: "TRUE_FALSE" }]);
    expect(dup.section.mapidRules?.filter((r) => r.groupId === dup.copy.id)).toEqual([]);
  });

  it("đổi Câu đơn ↔ Câu chùm (modePatch) không tự gắn điều kiện", () => {
    const single = block("b1", { questionCount: 8 });
    const sec = section("sec", "ANH", [single]);
    const asSet = writeRow(sec, "b1", modePatch(single, "set")).blocks[0]!;
    expect(conditionSummary(asSet)).toEqual([]);
    expect(asSet).toMatchObject({ questionType: "QUESTION_SET", tagCodes: [], knowledgeScope: null, matrix: null });

    const backSingle = writeRow(section("sec", "ANH", [asSet]), "b1", modePatch(asSet, "single")).blocks[0]!;
    expect(conditionSummary(backSingle)).toEqual([]);
    expect(backSingle).toMatchObject({ questionType: "SINGLE_CHOICE", tagCodes: [], knowledgeScope: null, matrix: null });
  });

  it("Mặc định của môn (resolveMatrixDefaultSnapshot & resetMatrixSectionBlocks) và addMatrixBlock không gắn sẵn điều kiện trên dòng", () => {
    const tpl = {
      code: "HSA_SUBJECT_TOAN",
      kind: "HSA",
      scope: "SUBJECT",
      buildMode: "STANDARD",
      parts: [
        {
          sections: [
            {
              subjectCode: "TOAN",
              blocks: [
                {
                  name: "Một đáp án",
                  questionType: "SINGLE_CHOICE",
                  questionCount: 35,
                  requiredPointsPerQuestion: 1,
                  knowledgeScope: { nodeIds: ["n1"] },
                  matrix: { mode: "SEPARATE", unit: "COUNT", cells: [], byGrade: [], byDifficulty: [{ code: "NB", value: 10 }] },
                },
              ],
            },
          ],
        },
      ],
    } as unknown as ExamTemplate;

    const current = section("s1", "TOAN", [block("b1", { questionCount: 10, tagCodes: ["OLD"] })]);
    const fromTpl = resolveMatrixDefaultSnapshot(current, "HSA", tpl, [], undefined)!;
    const resetTpl = resetMatrixSectionBlocks(current, fromTpl);
    expect(resetTpl.blocks[0]).toMatchObject({ tagCodes: [], knowledgeScope: null, matrix: null });

    const baselineParts = [
      {
        id: "p1",
        order: 1,
        name: "P1",
        mode: "FIXED",
        durationMinutes: 75,
        questionCount: 10,
        questionCountOnPaper: 10,
        questionCountRequired: 10,
        participation: { mode: "ALL", choose: null },
        maxPoints: 10,
        sections: [
          section("s1", "TOAN", [
            block("b1", {
              questionCount: 10,
              tagCodes: ["OLD"],
              knowledgeScope: { nodeIds: ["n1"] },
              matrix: { mode: "SEPARATE", unit: "COUNT", cells: [], byGrade: [], byDifficulty: [{ code: "NB", value: 5 }] },
              slots: [{ index: 1, tagCodes: ["VAN_THO"] }],
              topicQuotas: [{ id: "tq1", name: "Chủ đề", nodeIds: ["n1"], count: 5, enforcement: "REQUIRED" }],
            }),
          ]),
        ],
        options: [],
      },
    ] as unknown as ExamPart[];
    const fromBaseline = resolveMatrixDefaultSnapshot(current, "HSA", null, [], baselineParts)!;
    const resetBaseline = resetMatrixSectionBlocks(current, fromBaseline);
    expect(resetBaseline.blocks[0]).toMatchObject({ tagCodes: [], knowledgeScope: null, matrix: null });
    expect(resetBaseline.blocks[0]!.slots).toBeUndefined();
    expect(resetBaseline.blocks[0]!.topicQuotas).toBeUndefined();

    const added = addMatrixBlock(current, "QUESTION_SET", "Câu chùm").blocks.at(-1)!;
    expect(added).toMatchObject({ tagCodes: [], knowledgeScope: null, matrix: null });
  });

  it("cột Điều kiện hiển thị 'Không có' và màn Sửa dòng hiển thị 'Chưa thêm điều kiện nào.' khi dòng không có điều kiện", async () => {
    const user = userEvent.setup();
    boot({
      kind: "HSA",
      parts: [
        wirePart([
          wireSection("sec-anh", "ANH", [
            wireBlock("r-read-2", {
              name: "Đọc hiểu 2",
              questionType: "QUESTION_SET",
              setCount: 1,
              setSize: 8,
              questionCount: 8,
              childAnswerType: "SINGLE_CHOICE",
              tagCodes: [],
            }),
          ]),
        ]),
      ],
    });
    openStructure("?section=sec-anh");
    await screen.findByRole("heading", { name: "Các dòng lấy câu" });
    const row = document.querySelector<HTMLElement>('[data-form-row="r-read-2"]')!;
    expect(within(row).getByText("Không có")).toBeInTheDocument();

    await user.click(within(row).getByRole("button", { name: /Sửa dòng Đọc hiểu 2/ }));
    const editor = document.querySelector<HTMLElement>('[data-form-row-editor="r-read-2"]')!;
    expect(within(editor).getByText("Chưa thêm điều kiện nào.")).toBeInTheDocument();
  });
});
