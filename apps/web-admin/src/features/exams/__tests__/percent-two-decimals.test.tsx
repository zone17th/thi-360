import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { CountPercentInput } from "../subject-forms/count-percent-input";
import { createRawInputStore } from "../subject-forms/raw-input-store";
import { ReferenceBlock } from "../subject-forms/reference-block";
import { subjectFormFor } from "../subject-forms/registry";
import type { BlockMatrix } from "../types";
import { renderWithProviders } from "@/test/render";
import { block, section as buildSection } from "./subject-form-builders";
import { MATH_AXES, MATH_LABELS, mathReference } from "./tsa-math-harness";

vi.mock(import("@/features/content/api"), async (importOriginal) => {
  const actual = await importOriginal();
  const getContentReference = async () => mathReference();
  return { ...actual, getContentReference, defaultContentApiDeps: { getContentReference } };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

// Chuyển từ tsa-math-percent.test.tsx (file đó bỏ cùng màn dòng của Toán TSA, UNI-3060): luật 1 chữ số thập phân
// chỉ của TSA, kỳ cũ vẫn nhận 2. SP2E bỏ nhập tỷ lệ từ uniworkos 1760: ReferenceBlock đối chứng chạy trên V-ACT.
describe("đối chứng kỳ cũ: tỷ lệ cho phép 2 chữ số thập phân", () => {
  it("BCA / V-ACT: CountPercentInput và ReferenceBlock giữ tỷ lệ cũ và cho phép 2 chữ số thập phân", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithProviders(
      <CountPercentInput label="Dòng BCA" entry="COUNT_OR_PERCENT" total={40} count={10} fieldName="COUNT" onChange={onChange} />,
    );
    await user.type(screen.getByRole("textbox", { name: "Tỷ lệ (%)" }), "30");
    expect(onChange).toHaveBeenLastCalledWith({ count: 12, percent: 30 });
    cleanup();

    const vactMatrix: BlockMatrix = {
      mode: "SEPARATE",
      unit: "PERCENT",
      basis: "QUESTION",
      gradeEnforcement: "REFERENCE",
      difficultyEnforcement: "REFERENCE",
      cells: [],
      byGrade: [],
      byDifficulty: [
        { code: "NB", value: 42.5 },
        { code: "TH", value: 57.5 },
      ],
    };
    const initial = buildSection("sec-ly", "LY", [block("b1", { questionCount: 40 })], { questionCount: 40, matrix: vactMatrix });
    function VactHarness() {
      const [section, setSection] = useState(initial);
      return (
        <ReferenceBlock
          legacy={false}
          section={section}
          entry={subjectFormFor("VACT", "ANH")!}
          axes={MATH_AXES}
          labels={MATH_LABELS}
          subjectName="Vật lí"
          count={40}
          budgetCount={40}
          rawInputs={createRawInputStore()}
          reference={mathReference()}
          examQuotas={[]}
          topicError={null}
          onChange={(update) => setSection(update)}
        />
      );
    }
    renderWithProviders(<VactHarness />);
    await user.click(screen.getByText("Phân bổ đối chiếu"));
    const cell = screen.getByRole("textbox", { name: "Độ khó: Nhận biết, tỷ lệ" });
    await user.clear(cell);
    await user.type(cell, "37,55");
    expect(cell).toHaveValue("37,55");
    expect(cell).not.toHaveAttribute("aria-invalid");
    expect(document.querySelector("[data-percent-decimals-error]")).toBeNull();
  });
});
