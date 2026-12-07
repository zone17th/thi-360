import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { UiStringsProvider } from "../../components/ui-strings";
import { UI_STRINGS_EN, UI_STRINGS_VI } from "../../messages/ui-strings";
import type { KitQuestion } from "../types";
import { Live, shortAnswer } from "./fixtures";

describe("Câu Trả lời ngắn (AC-9)", () => {
  it("giá trị {text} theo từng ký tự gõ", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    render(<Live question={shortAnswer} onValue={onValue} />);
    await user.type(screen.getByRole("textbox", { name: UI_STRINGS_VI.question.answerLabel }), "42");
    expect(onValue).toHaveBeenLastCalledWith({ text: "42" });
  });

  it("có hướng dẫn nhập và không có dòng dấu phẩy hoặc dấu chấm đều được", () => {
    const { container } = render(<Live question={shortAnswer} />);
    expect(container.textContent).toContain("Số nguyên");
    expect(container.textContent).not.toMatch(/dấu phẩy|dấu chấm/i);
  });

  // Outcome khác BLANK: nhánh `text.trim() === ""` mới là thứ làm hiện "Chưa trả lời" (R1-17).
  it("chuỗi chỉ có khoảng trắng tính là bỏ trống ở màn xem lại", () => {
    render(
      <Live
        question={shortAnswer}
        mode="review"
        initial={{ text: "   " }}
        review={{ outcome: "WRONG", earned: 0, max: 1 }}
      />,
    );
    expect(screen.getByText(UI_STRINGS_VI.question.notAnswered)).toBeInTheDocument();
  });

  // UNI-3065 (uniworkos 1774): câu nhập từ ngân hàng không có `inputHint` và `answerFormat` (như CH-001506 trên demo).
  const noHint: KitQuestion = {
    ...shortAnswer,
    id: "q-short-no-hint",
    body: { type: "SHORT_ANSWER", answers: ["17"], inputHint: null, answerFormat: null },
  };

  it.each([
    ["vi", UI_STRINGS_VI],
    ["en", UI_STRINGS_EN],
  ] as const)("không có hướng dẫn nhập thì ẩn cả đoạn hướng dẫn (%s)", (locale, strings) => {
    const { container } = render(
      <UiStringsProvider locale={locale}>
        <Live question={noHint} />
      </UiStringsProvider>,
    );
    expect(container.textContent).not.toContain(strings.question.hintPrefix);
    expect(container.textContent).not.toContain(strings.question.shortAnswerNote);
    expect(screen.getByRole("textbox", { name: strings.question.answerLabel })).not.toHaveAttribute("aria-describedby");
  });

  it.each([
    ["vi", UI_STRINGS_VI],
    ["en", UI_STRINGS_EN],
  ] as const)("có hướng dẫn nhập thì hiện hướng dẫn kèm câu so khớp (%s)", (locale, strings) => {
    render(
      <UiStringsProvider locale={locale}>
        <Live question={shortAnswer} />
      </UiStringsProvider>,
    );
    const input = screen.getByRole("textbox", { name: strings.question.answerLabel });
    const note = document.getElementById(input.getAttribute("aria-describedby") ?? "");
    expect(note).toHaveTextContent(`${strings.question.hintPrefix} Số nguyên · 0-9. ${strings.question.shortAnswerNote}`);
  });
});
