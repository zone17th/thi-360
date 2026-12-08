import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getContentReferenceFixture } from "@/test/fixtures/content-reference";
import { renderWithProviders } from "@/test/render";
import type { ContentReference } from "@/features/content/types";
import { mapParts } from "../api-mapping";
import type { SectionContext } from "../components/exam-structure-draft";
import { KIND_PANELS } from "../subject-forms/kind-panels";
import { MatrixForm } from "../subject-forms/matrix-form";
import { createRawInputStore } from "../subject-forms/raw-input-store";
import { selectAllSubjectForms } from "../subject-forms/selection";
import { standardExam } from "./subject-form-builders";
import { tsaTemplateWire } from "./tsa-payload-harness";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

/** UNI-1764 (08/12): cả 5 môn TSA dùng ma trận như Toán HSA, không có điểm cắm riêng của kỳ. */
describe("KIND_PANELS & MatrixForm của TSA (UNI-1764)", () => {
  it.each(["TOAN", "VAN", "LY", "HOA", "SINH"])("TSA:%s không có điểm cắm riêng", (subject) => {
    expect(KIND_PANELS.TSA?.[subject]).toBeUndefined();
  });

  it("cả 5 môn của mẫu TSA_FULL mở MatrixForm, mặc định Không giới hạn MAPID, Bắt buộc (FIXED_REQUIRED), VAN ẩn Khối lớp", async () => {
    const parts = mapParts(tsaTemplateWire("TSA_FULL").structure.parts);
    const selected = selectAllSubjectForms(standardExam("TSA"), parts);
    const reference: ContentReference = await getContentReferenceFixture();
    const axes = {
      grades: reference.grades.map((grade) => grade.code),
      difficulties: reference.difficulties.map((difficulty) => difficulty.code),
    };

    const subjects: string[] = [];
    for (const part of parts) {
      for (const section of part.sections) {
        subjects.push(section.subjectCode);
        expect(selected[section.id], `select ${section.subjectCode}`).toEqual({ form: "MATRIX", notice: false });

        const context: SectionContext = {
          part,
          option: null,
          section,
          location: { partId: part.id, optionId: null, sectionId: section.id },
        };
        const view = renderWithProviders(
          <MatrixForm
            context={context}
            subjectName={section.subjectCode}
            axes={axes}
            labels={{ grade: (value) => value, difficulty: (value) => value }}
            reference={reference}
            onChange={() => undefined}
            examId="exam-tsa"
            examKind="TSA"
            rawInputs={createRawInputStore()}
          />,
        );

        // Không gắn MAPID mặc định: chế độ "Không giới hạn MAPID" được chọn.
        expect(screen.getByTestId("mapid-mode-all")).toBeChecked();
        expect(screen.queryByRole("radio", { name: /Theo vị trí của mẫu/i })).toBeNull();
        expect(screen.queryByRole("radio", { name: /Theo phân bổ tùy chỉnh/i })).toBeNull();

        // FIXED_REQUIRED như Toán HSA: không có nút bật/tắt "Áp dụng khi sinh đề", chỉ có nhãn Bắt buộc.
        expect(screen.queryByText(/Áp dụng khi sinh đề/i)).toBeNull();
        expect(screen.getAllByText("Bắt buộc").length).toBeGreaterThan(0);

        if (section.subjectCode === "VAN") {
          expect(screen.queryByRole("heading", { level: 4, name: "Khối lớp" })).toBeNull();
          expect(screen.getByRole("heading", { level: 4, name: "Độ khó" })).toBeInTheDocument();
          expect(screen.getByDisplayValue("Bài đọc")).toBeInTheDocument();
        } else {
          expect(screen.getByRole("heading", { level: 4, name: "Khối lớp" })).toBeInTheDocument();
          expect(screen.getByRole("heading", { level: 4, name: "Độ khó" })).toBeInTheDocument();
        }

        view.unmount();
      }
    }
    expect(subjects).toEqual(["TOAN", "VAN", "LY", "HOA", "SINH"]);
  });
});
