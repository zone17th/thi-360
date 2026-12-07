import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import english from "@/messages/en.json";
import { renderWithProviders } from "@/test/render";
import { mapParts } from "../api-mapping";
import { markCheckRan } from "../check-session";
import { ExamStructureList } from "../components/exam-structure-list";
import { SectionCheckStatusHint } from "../components/section-check-status";
import type { StructureIssue } from "../matrix";
import { useRunExamCheck } from "../review-queries";
import type { ExamSectionState } from "../types";
import { checkResultWire, EXAM_ID, EXAM_PATH, FakeServer } from "./fake-exams-server";
import { wirePart, wireSection } from "./subject-form-harness";

type State = ExamSectionState["state"];
interface Options { ran?: boolean; locale?: "vi" | "en"; issues?: StructureIssue[] }

const parts = () => mapParts([wirePart([wireSection("s", "TOAN", []), wireSection("other", "TOAN", [])])] as Parameters<typeof mapParts>[0]);
const states = (state: State): ExamSectionState[] => [{ partId: "part-1", sectionId: "s", subjectCode: "TOAN", state }];
const rowError = (key: string, sectionId: string, severity = "ERROR") => ({ key, sectionId, subjectCode: "TOAN", severity, code: "ROW_SHORTAGE" });
const withErrors = (...issues: ReturnType<typeof rowError>[]) => ({ ...checkResultWire("INVALID"), groups: [{ group: "SOURCE", issues }] });
const configIssue: StructureIssue = { code: "BLOCKS_TOTAL", location: { partId: "part-1", optionId: null, sectionId: "s" }, expected: 1, actual: 0 };

function serve(check: Record<string, unknown> | null) {
  const server = new FakeServer().on("GET", `${EXAM_PATH}/check`, { status: 200, body: check });
  server.install();
  return server;
}
const intl = (locale: "vi" | "en") => (locale === "en" ? { locale, messages: english } : undefined);

function list(state: State, check: Record<string, unknown> | null, { ran = false, locale = "vi", issues = [] }: Options = {}) {
  const server = serve(check);
  if (ran) markCheckRan(EXAM_ID);
  const select = vi.fn();
  renderWithProviders(
    <ExamStructureList examId={EXAM_ID} parts={parts()} combinations={[]} issues={issues}
      selection={{ kind: "section", sectionId: "s" }}
      names={{ subject: () => "Math", combination: String }} onSelect={select}
      sectionStates={states(state)} />,
    intl(locale),
  );
  return { select, server };
}

/** Nhãn ở đầu panel môn: cùng dữ liệu với danh sách, kèm một nút đứng sau để kiểm thứ tự Tab. */
function hint(state: State, check: Record<string, unknown> | null, { ran = true, locale = "vi", issues = [] }: Options = {}) {
  serve(check);
  if (ran) markCheckRan(EXAM_ID);
  renderWithProviders(
    <div>
      <SectionCheckStatusHint examId={EXAM_ID} parts={parts()} sectionStates={states(state)} issues={issues} sectionId="s" subject="Math" />
      <button type="button">next</button>
    </div>,
    intl(locale),
  );
}

describe("Bước 2, danh sách trái: nhãn kiểm nguồn chỉ hiện sau khi phiên đã chạy kiểm ở bước 4 (UNI-3062)", () => {
  it.each(["NEEDS_CHECK", "INCOMPLETE"] as const)("chưa chạy kiểm trong phiên: %s không hiện nhãn và không đọc kết quả kiểm", async (state) => {
    const { server } = list(state, withErrors(rowError("a", "s")));
    const subject = screen.getByRole("button", { current: true });
    expect(subject.closest("li")).not.toHaveAttribute("data-section-row");
    expect(screen.queryByText(/Cần kiểm tra lại|Chưa hoàn tất/)).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(server.calls("GET", `${EXAM_PATH}/check`)).toHaveLength(0);
  });

  it("“Chưa hoàn tất” do cấu hình thiếu ngay ở bước 2 vẫn hiện khi chưa chạy kiểm; “Đã kiểm tra” không phải cảnh báo nên giữ", () => {
    list("INCOMPLETE", null, { issues: [configIssue] });
    expect(screen.getByText("Chưa hoàn tất")).toBeInTheDocument();
    screen.getByText("Chưa hoàn tất").closest("li")!.remove();
    list("CHECKED", null);
    expect(screen.getByText("Đã kiểm tra")).toBeInTheDocument();
  });

  it.each(["vi", "en"] as const)("%s: phiên đã chạy kiểm và môn còn lỗi: hiện nhãn, chỉ là chữ, không có bảng nổi hay liên kết", async (locale) => {
    const { select } = list("INCOMPLETE", withErrors(rowError("a", "s")), { ran: true, locale });
    const label = locale === "vi" ? "Chưa hoàn tất" : "Incomplete";
    const chip = await screen.findByText(label);
    const row = chip.closest("li")!;
    const subject = within(row).getByRole("button", { current: true });
    expect(row).toHaveClass("bg-primary-100");
    expect(within(row).getAllByRole("button")).toEqual([subject]);
    expect(screen.queryByRole("link")).toBeNull();
    await userEvent.hover(chip);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(select).not.toHaveBeenCalled();
  });

  it("phiên đã chạy kiểm nhưng lần kiểm không có lỗi ở môn: không hiện nhãn cảnh báo", async () => {
    const { server } = list("NEEDS_CHECK", withErrors(rowError("b", "other"), rowError("w", "s", "WARNING")), { ran: true });
    await waitFor(() => expect(server.calls("GET", `${EXAM_PATH}/check`).length > 0).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Cần kiểm tra lại")).toBeNull();
  });

  it("nhãn hiện ngay khi một lần kiểm của phiên vừa có kết quả", async () => {
    list("NEEDS_CHECK", { ...withErrors(rowError("a", "s")), stale: true, invalidReason: "STRUCTURE_CHANGED" });
    expect(screen.queryByText("Cần kiểm tra lại")).toBeNull();
    act(() => markCheckRan(EXAM_ID));
    expect(await screen.findByText("Cần kiểm tra lại")).toBeInTheDocument();
  });

  it("chạy kiểm nguồn ở bước 4 thành công thì đánh dấu phiên", async () => {
    new FakeServer().on("POST", `${EXAM_PATH}/check`, { status: 200, body: checkResultWire() }).install();
    let run: ReturnType<typeof useRunExamCheck> | null = null;
    function Runner() {
      run = useRunExamCheck(EXAM_ID);
      return null;
    }
    renderWithProviders(<Runner />);
    expect(window.sessionStorage.length).toBe(0);
    await act(() => run!.mutateAsync({}));
    expect(window.sessionStorage.getItem(`thi360.exam-check-ran.${EXAM_ID}`)).toBe("1");
  });
});

describe("Bước 2, đầu panel môn: nhãn kèm giải thích và «Mở bước 4» (UNI-3062)", () => {
  it("chưa chạy kiểm trong phiên: không hiện gì", () => {
    hint("NEEDS_CHECK", withErrors(rowError("a", "s")), { ran: false });
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it.each(["vi", "en"] as const)("%s: bàn phím mở nhãn, đọc giải thích, Tab tới bước 4; Escape về nhãn", async (locale) => {
    hint("NEEDS_CHECK", { ...withErrors(rowError("a", "s")), stale: true, invalidReason: "STRUCTURE_CHANGED" }, { locale });
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", { name: locale === "vi" ? "Cần kiểm tra lại: Math" : "Needs recheck: Math" });
    await user.tab();
    expect(trigger).toHaveFocus();
    const popup = await screen.findByRole("dialog");
    expect(trigger).toHaveAccessibleDescription(locale === "vi" ? /Cấu trúc bài thi đã đổi/ : /The exam structure has changed/);
    expect(popup).toHaveTextContent(locale === "vi" ? /“Kiểm tra cấu trúc” chỉ soát cấu hình/ : /“Check structure” only checks the configuration/);
    await user.tab();
    const link = within(popup).getByRole("link", { name: locale === "vi" ? "Mở bước 4" : "Open step 4" });
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute("href", `/exams/${EXAM_ID}/review`);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("Tab sau liên kết đi tiếp tới phần tử kế của panel, không mắc kẹt trong bảng nổi", async () => {
    hint("INCOMPLETE", withErrors(rowError("a", "s")));
    const user = userEvent.setup();
    await screen.findByRole("button", { name: "Chưa hoàn tất: Math" });
    await user.tab();
    await user.tab();
    expect(screen.getByRole("link", { name: "Mở bước 4" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "next" })).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each(["vi", "en"] as const)("%s: chỉ đếm lỗi xác định của môn, bỏ trùng qua nhóm và đường thi", async (locale) => {
    const first = rowError("a", "s");
    hint("INCOMPLETE", { ...checkResultWire("INVALID"), groups: [{ group: "SOURCE", issues: [first, rowError("b", "other"), rowError("w", "s", "WARNING")] }],
      paths: [{ pathId: "p", result: "INVALID", issues: [first, rowError("c", "s")] }] }, { locale });
    const trigger = await screen.findByRole("button", { name: new RegExp(locale === "vi" ? "Chưa hoàn tất" : "Incomplete") });
    await userEvent.pointer({ keys: "[TouchA]", target: trigger });
    const popup = await screen.findByRole("dialog");
    expect(popup).toHaveTextContent(locale === "vi" ? /2 lỗi ở môn này/ : /2 errors in this subject/);
    expect(popup).toHaveTextContent(locale === "vi" ? /sửa.*kiểm tra lại/i : /fix.*check again/i);
    expect(within(popup).getByRole("link")).toBeInTheDocument();
  });

  it("cấu hình chưa hoàn tất ở bước 2, chưa chạy kiểm: giải thích theo cấu hình, không mượn số lỗi", async () => {
    hint("INCOMPLETE", { ...checkResultWire("INVALID"), issueCount: 27, groups: [] }, { ran: false, issues: [configIssue] });
    await userEvent.hover(screen.getByRole("button", { name: /Chưa hoàn tất/ }));
    const popup = await screen.findByRole("dialog");
    expect(popup).toHaveTextContent(/cấu hình.*chưa hoàn tất/i);
    expect(popup).not.toHaveTextContent(/27|0 lỗi/);
  });

  it.each(["vi", "en"] as const)("%s: trạng thái đã kiểm tra xác nhận đủ nguồn và không có liên kết bước 4", async (locale) => {
    hint("CHECKED", null, { ran: false, locale });
    await userEvent.hover(screen.getByRole("button", { name: new RegExp(locale === "vi" ? "Đã kiểm tra" : "Checked") }));
    const popup = await screen.findByRole("dialog");
    expect(popup).toHaveTextContent(locale === "vi" ? /đủ câu để sinh đề theo cấu trúc đã lưu/ : /enough questions to generate a paper/);
    expect(within(popup).queryByRole("link")).toBeNull();
  });
});
