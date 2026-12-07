import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/render";
import { BenefitList } from "./benefit-list";

describe("BenefitList (UNI-3067)", () => {
  it("shows each benefit as its own bullet, result view first, note after the list", () => {
    renderWithProviders(
      <BenefitList
        benefits={{ aiExplanation: true, strengthWeakness: false, practice: true, note: "Ghi chú quyền lợi" }}
        resultViewLabel="Điểm, đáp án và lời giải"
      />,
    );

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Mức xem kết quả: Điểm, đáp án và lời giải",
      "Giải thích bằng AI: Có",
      "Đánh giá điểm mạnh, điểm yếu: Không",
      "Ôn luyện bổ sung: Có",
    ]);
    expect(screen.getByText("Ghi chú quyền lợi")).toHaveAttribute("data-exam-content");
  });

  it("omits the result view bullet when there is no label", () => {
    renderWithProviders(<BenefitList benefits={{ aiExplanation: false, strengthWeakness: false, practice: false }} />);
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(3);
  });
});
