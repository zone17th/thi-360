import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import referenceFixture from "@/test/fixtures/content-reference.json";
import type { ContentReference } from "@/features/content/types";
import { renderWithProviders } from "@/test/render";
import { BlockMatrixEditor } from "../components/block-matrix-editor";
import { TopicQuotaTable } from "../components/topic-quota-table";
import { HsaExamContext, normalizeHsaParts, useHsaNormalizedDraft } from "../hsa-enforcement";
import { emptyMatrix } from "../matrix";
import { EnforcementControl } from "../subject-forms/enforcement-control";
import type { BlockMatrix, ExamPart, QuestionBlock, QuotaEnforcement, TopicQuota } from "../types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const reference = referenceFixture as unknown as ContentReference;
const axes = { grades: ["GRADE_10", "GRADE_11"], difficulties: ["RECOGNITION", "COMPREHENSION"] };
const labels = { grade: (code: string) => code, difficulty: (code: string) => code };

const block = (matrix: BlockMatrix): QuestionBlock & { matrix: BlockMatrix; questionCount: number } => ({
  id: "blk-1",
  name: "Nhóm",
  questionType: "SINGLE_CHOICE",
  questionCount: 10,
  setCount: null,
  setSize: null,
  requiredPointsPerQuestion: null,
  knowledgeScope: null,
  tagCodes: [],
  matrix,
  childAnswerType: null,
  templateGroupCode: null,
  answerTypeLocked: false,
});

function Matrix({ matrix, hsa }: { matrix: BlockMatrix; hsa: boolean }) {
  const part = (value: BlockMatrix) =>
    ({
      id: "p1",
      order: 1,
      name: "P",
      mode: "FIXED",
      sections: [{ id: "s1", subjectCode: "MATH", questionCount: 10, knowledgeScope: null, answerQuotas: null, matrix: value, choiceGroup: null, blocks: [], topicQuotas: [] }],
      options: [],
    }) as unknown as ExamPart;
  const [parts, setParts] = useState<ExamPart[]>(() => [part(matrix)]);
  const [baseline] = useState(() => JSON.stringify([part(matrix)]));
  useHsaNormalizedDraft(hsa, parts, setParts);
  const draft = parts[0]!.sections[0]!.matrix!;
  return (
    <HsaExamContext.Provider value={hsa}>
      <div data-testid="draft-state" data-dirty={JSON.stringify(parts) !== baseline} data-payload={JSON.stringify(parts)}>
        <BlockMatrixEditor
          block={block(draft)}
          axes={axes}
          labels={labels}
          competencies={[]}
          onChange={(next) => setParts([part(next)])}
          available={undefined}
          availableState="loading"
        />
      </div>
    </HsaExamContext.Provider>
  );
}

const referenceMatrix = (over: Partial<BlockMatrix> = {}): BlockMatrix => ({
  ...emptyMatrix(),
  gradeEnforcement: "REFERENCE",
  difficultyEnforcement: "REFERENCE",
  ...over,
});

const topic = (over: Partial<TopicQuota> = {}): TopicQuota => ({
  id: "q1",
  name: "Xác suất",
  nodeIds: [],
  count: 3,
  enforcement: "REFERENCE",
  basis: "QUESTION",
  ...over,
});

describe("EnforcementControl (TOGGLE): không khóa cứng mức theo mẫu ở HSA hay kỳ thi khác (UNI-1769)", () => {
  it("HSA, đơn vị câu: người soạn vẫn chuyển được giữa Bắt buộc và Tham khảo", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: QuotaEnforcement) => void>();
    renderWithProviders(
      <HsaExamContext.Provider value>
        <EnforcementControl mode="TOGGLE" legend="ma trận" name="m" value="REQUIRED" onChange={onChange} basis="QUESTION" />
      </HsaExamContext.Provider>,
    );
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    await user.click(screen.getByRole("radio", { name: "Tham khảo" }));
    expect(onChange).toHaveBeenCalledWith("REFERENCE");
  });

  it("đơn vị không phải câu: giữ ràng buộc thật, khóa chọn Bắt buộc kèm lý do", () => {
    renderWithProviders(
      <HsaExamContext.Provider value>
        <EnforcementControl mode="TOGGLE" legend="ma trận" name="m" value="REFERENCE" onChange={() => undefined} basis="POINTS" />
      </HsaExamContext.Provider>,
    );
    expect(screen.getByRole("radio", { name: "Bắt buộc" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Tham khảo" })).toBeChecked();
    expect(screen.getByText(/Phân bố bắt buộc phải tính theo câu/)).toBeInTheDocument();
  });

  it("chỉ tiêu trải nhiều môn: khóa chọn Bắt buộc kèm lý do", () => {
    renderWithProviders(
      <HsaExamContext.Provider value>
        <EnforcementControl
          mode="TOGGLE"
          legend="Lớp"
          name="q"
          value="REFERENCE"
          onChange={() => undefined}
          basis="QUESTION"
          lockRequiredReason="Chỉ tiêu trải nhiều môn chỉ ở mức Tham khảo."
        />
      </HsaExamContext.Provider>,
    );
    expect(screen.getByRole("radio", { name: "Bắt buộc" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Tham khảo" })).toBeChecked();
    expect(screen.getByText("Chỉ tiêu trải nhiều môn chỉ ở mức Tham khảo.")).toBeInTheDocument();
  });
});

describe("Ma trận và chỉ tiêu chủ đề trong bài HSA không bị ép chuyển mức (UNI-1769)", () => {
  it("ma trận kết hợp ở mức Tham khảo giữ nguyên Tham khảo và hiện đủ nút chuyển mức", () => {
    renderWithProviders(
      <Matrix matrix={referenceMatrix({ cells: [{ gradeCode: "GRADE_10", difficultyCode: "RECOGNITION", value: 10 }] })} hsa />,
    );
    expect(screen.getByRole("radio", { name: "Tham khảo" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Bắt buộc" })).not.toBeDisabled();
    expect(screen.getByTestId("draft-state")).toHaveAttribute("data-dirty", "false");
    const payload = screen.getByTestId("draft-state").getAttribute("data-payload") ?? "";
    expect(payload).toContain('"gradeEnforcement":"REFERENCE"');
    expect(payload).toContain('"difficultyEnforcement":"REFERENCE"');
  });

  it("chỉ tiêu chủ đề ở HSA vẫn cho chọn giữa Bắt buộc và Tham khảo", () => {
    renderWithProviders(
      <HsaExamContext.Provider value>
        <TopicQuotaTable
          id="s1"
          quotas={[topic()]}
          onChange={() => undefined}
          total={30}
          levelName="Toán học"
          subjectCode="MATH"
          reference={reference}
          axes={axes}
          labels={labels}
        />
      </HsaExamContext.Provider>,
    );
    const radios = screen.getAllByRole("radio");
    expect(radios.some((radio) => within(radio.parentElement!).queryByText("Tham khảo") !== null)).toBe(true);
  });

  it("normalizeHsaParts không tự đổi Tham khảo sang Bắt buộc", () => {
    const part = {
      id: "p1",
      order: 1,
      name: "P",
      mode: "FIXED",
      sections: [
        {
          id: "s1",
          subjectCode: "MATH",
          questionCount: 10,
          knowledgeScope: null,
          answerQuotas: null,
          matrix: referenceMatrix({ cells: [{ gradeCode: "GRADE_10", difficultyCode: "RECOGNITION", value: 5 }] }),
          choiceGroup: null,
          blocks: [],
          topicQuotas: [topic()],
        },
      ],
      options: [],
    } as unknown as ExamPart;
    const parts = [part];
    expect(normalizeHsaParts(parts)).toBe(parts);
  });
});
