import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import english from "@/messages/en.json";
import { renderWithProviders } from "@/test/render";
import { mapParts } from "../api-mapping";
import { ExamStructureList } from "../components/exam-structure-list";
import type { StructureIssue } from "../matrix";
import type { ExamSectionState } from "../types";
import { checkResultWire, EXAM_ID, EXAM_PATH, FakeServer } from "./fake-exams-server";
import { wirePart, wireSection } from "./subject-form-harness";

function list(state: ExamSectionState["state"], check: Record<string, unknown> | null, locale: "vi" | "en" = "vi", issues: StructureIssue[] = []) {
  new FakeServer().on("GET", `${EXAM_PATH}/check`, { status: 200, body: check }).install();
  const parts = mapParts([wirePart([wireSection("s", "TOAN", []), wireSection("other", "TOAN", [])])] as Parameters<typeof mapParts>[0]);
  const select = vi.fn();
  renderWithProviders(
    <ExamStructureList examId={EXAM_ID} parts={parts} combinations={[]} issues={issues}
      selection={{ kind: "section", sectionId: "s" }}
      names={{ subject: () => "Math", combination: String }} onSelect={select}
      sectionStates={[{ partId: "part-1", sectionId: "s", subjectCode: "TOAN", state }]} />,
    locale === "en" ? { locale, messages: english } : undefined,
  );
  return select;
}

const rowError = (key: string, sectionId: string, severity = "ERROR") => ({ key, sectionId, subjectCode: "TOAN", severity, code: "ROW_SHORTAGE" });

describe("Giải thích trạng thái kiểm nguồn từng môn", () => {
  it("đọc tên, số câu và cảnh báo trước nhãn ở hàng dưới; nền chọn bao cả hai nút", () => {
    list("NEEDS_CHECK", null, "vi", [
      { code: "BLOCKS_TOTAL", location: { partId: "part-1", optionId: null, sectionId: "s" }, expected: 1, actual: 0 },
    ]);
    const subject = screen.getByRole("button", { name: /^Math\s*0 câu\s*có lỗi cần xử lý$/, current: true });
    const row = subject.closest("li")!;
    const name = within(row).getByText("Math", { exact: true });
    const hint = within(row).getByRole("button", { name: "Cần kiểm tra lại: Math" });
    const count = within(row).getByText("0 câu");
    const warning = within(row).getByText("có lỗi cần xử lý");

    expect(row).toHaveClass("bg-primary-100");
    expect(row).toContainElement(hint);
    expect(row.querySelector("button button")).toBeNull();
    expect(within(row).getAllByRole("button")).toEqual([subject, hint]);
    expect(name.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(count.compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(warning.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("mũi tên từ nút môn bỏ qua nhãn và vẫn chọn được môn bằng bàn phím", async () => {
    const select = list("NEEDS_CHECK", null);
    const user = userEvent.setup();
    const subject = screen.getByRole("button", { current: true });
    const next = screen.getByRole("button", { name: /^Math\s*0 câu$/, current: false });
    subject.focus();
    await user.keyboard("{ArrowDown}");
    expect(next).toHaveFocus();
    await user.keyboard("{ArrowUp}{Enter}");
    expect(subject).toHaveFocus();
    expect(select).toHaveBeenCalledWith({ kind: "section", sectionId: "s" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each(["vi", "en"] as const)("%s: bàn phím mở nhãn, đọc giải thích, Tab tới bước 4; Escape về nhãn", async (locale) => {
    const select = list("NEEDS_CHECK", null, locale);
    const user = userEvent.setup();
    const label = locale === "vi" ? "Cần kiểm tra lại" : "Needs recheck";
    const trigger = screen.getByRole("button", { name: new RegExp(label) });
    const subject = trigger.closest("li")!.querySelector<HTMLElement>("[data-list-item]")!;
    expect(subject.contains(trigger)).toBe(false);
    subject.focus();
    await user.tab();
    expect(trigger).toHaveFocus();
    const popup = await screen.findByRole("dialog");
    await waitFor(() => expect(trigger).toHaveAccessibleDescription(locale === "vi" ? /chưa có kết quả kiểm nguồn câu/i : /no question source check result/i));
    expect(popup).toHaveTextContent(locale === "vi" ? /“Kiểm tra cấu trúc” chỉ soát cấu hình/ : /“Check structure” only checks the configuration/);
    await user.tab();
    const link = within(popup).getByRole("link", { name: locale === "vi" ? "Mở bước 4" : "Open step 4" });
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute("href", `/exams/${EXAM_ID}/review`);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
    expect(select).not.toHaveBeenCalled();
  });

  it.each(["vi", "en"] as const)("%s: chỉ đếm lỗi xác định của section, bỏ trùng qua nhóm và đường thi", async (locale) => {
    const first = rowError("a", "s");
    const other = rowError("b", "other");
    list("INCOMPLETE", { ...checkResultWire("INVALID"), groups: [{ group: "SOURCE", issues: [first, other, rowError("w", "s", "WARNING")] }],
      paths: [{ pathId: "p", result: "INVALID", issues: [first, rowError("c", "s")] }] }, locale);
    const trigger = screen.getByRole("button", { name: new RegExp(locale === "vi" ? "Chưa hoàn tất" : "Incomplete") });
    await userEvent.pointer({ keys: "[TouchA]", target: trigger });
    const popup = await screen.findByRole("dialog");
    await waitFor(() => expect(popup).toHaveTextContent(locale === "vi" ? /2 lỗi ở môn này/ : /2 errors in this subject/));
    expect(popup).toHaveTextContent(locale === "vi" ? /sửa.*kiểm tra lại/i : /fix.*check again/i);
    expect(within(popup).getByRole("link")).toBeInTheDocument();
  });

  it("cấu hình chưa hoàn tất nhưng không có lỗi ở đúng môn: không mượn số lỗi của cả bài", async () => {
    list("INCOMPLETE", { ...checkResultWire("INVALID"), issueCount: 27, groups: [] });
    await userEvent.hover(screen.getByRole("button", { name: /Chưa hoàn tất/ }));
    const popup = await screen.findByRole("dialog");
    expect(popup).toHaveTextContent(/cấu hình.*chưa hoàn tất/i);
    expect(popup).not.toHaveTextContent(/27|0 lỗi/);
  });

  it("nêu đúng thay đổi đã biết ở cấp bài, không quy nó cho riêng môn", async () => {
    list("NEEDS_CHECK", { ...checkResultWire(), stale: true, invalidReason: "SOURCE_CHANGED" });
    await userEvent.hover(screen.getByRole("button", { name: /Cần kiểm tra lại/ }));
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent(/Ngân hàng câu của bài thi đã đổi/));
  });

  it("Tab sau liên kết quay lại mục kế trong danh sách, không mắc kẹt trong bảng nổi", async () => {
    list("NEEDS_CHECK", null);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: /Cần kiểm tra lại/ });
    const item = trigger.closest("li")!;
    item.querySelector<HTMLElement>("[data-list-item]")!.focus();
    await user.tab();
    await user.tab();
    expect(screen.getByRole("link", { name: "Mở bước 4" })).toHaveFocus();
    await user.tab();
    expect(item.nextElementSibling?.querySelector("[data-list-item]")).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each(["vi", "en"] as const)("%s: trạng thái đã kiểm tra xác nhận đủ nguồn và không yêu cầu kiểm lại", async (locale) => {
    list("CHECKED", null, locale);
    await userEvent.hover(screen.getByRole("button", { name: new RegExp(locale === "vi" ? "Đã kiểm tra" : "Checked") }));
    const popup = await screen.findByRole("dialog");
    expect(popup).toHaveTextContent(locale === "vi" ? /đủ câu để sinh đề theo cấu trúc đã lưu/ : /enough questions to generate a paper/);
    expect(within(popup).queryByRole("link")).toBeNull();
  });
});
