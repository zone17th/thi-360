import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionEditorView } from "../components/question-editor-view";
import { renderEn, seedQuestion, storedQuestion } from "./editor-test-kit";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/questions/new",
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  navigation.push.mockReset();
});

/** Câu 4 ý. Mặc định chấm theo số ý đúng; `perStatement` đặt cách chấm cộng từng ý. Câu không mang điểm (UNI-3061). */
function seedTrueFalse(perStatement = false) {
  return seedQuestion("TRUE_FALSE", (values) => {
    values.body.statements = ["a", "b", "c", "d"].map((letter, index) => ({
      id: `s${index + 1}`,
      content: `Mệnh đề ${letter}`,
      answer: index % 2 === 0 ? "TRUE" : "FALSE",
    }));
    values.body.scoringMethod = perStatement ? "PER_STATEMENT" : "COUNT_TABLE";
  });
}

/** Thân câu Đúng/Sai đã lưu không còn điểm ý hay bảng điểm. */
function expectNoPoints(body: unknown) {
  expect(body).not.toHaveProperty("scoreTable");
  const statements = (body as { statements: object[] }).statements;
  expect(statements.every((statement) => !("points" in statement))).toBe(true);
}

describe("trinh soan Dung/Sai hai cach cham, khong co diem (UNI-3061)", () => {
  it("mac dinh cham theo so y dung: khong co bang diem hay o diem tung y; luu chi gui cach cham", async () => {
    const user = userEvent.setup();
    const id = await seedTrueFalse();
    renderEn(<QuestionEditorView mode="edit" questionId={id} />);
    expect(await screen.findByRole("radio", { name: "By number of correct statements" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Points per statement" })).not.toBeChecked();
    expect(screen.queryByRole("group", { name: "Score by number of correct statements" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /^Statement a points/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save question" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith(`/questions/${id}`));
    expect(storedQuestion(id).body).toMatchObject({ scoringMethod: "COUNT_TABLE" });
    expectNoPoints(storedQuestion(id).body);
  });

  it("chuyen sang cham tung y: khong hien o diem, luu doi cach cham", async () => {
    const user = userEvent.setup();
    const id = await seedTrueFalse();
    renderEn(<QuestionEditorView mode="edit" questionId={id} />);
    await user.click(await screen.findByRole("radio", { name: "Points per statement" }));
    expect(screen.queryByRole("textbox", { name: /points/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Points total/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save question" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith(`/questions/${id}`));
    expect(storedQuestion(id).body).toMatchObject({ scoringMethod: "PER_STATEMENT" });
    expectNoPoints(storedQuestion(id).body);
  });

  it("them y roi doi cach cham: luu du 5 y, khong mang diem", async () => {
    const user = userEvent.setup();
    const id = await seedTrueFalse(true);
    renderEn(<QuestionEditorView mode="edit" questionId={id} />);
    expect(await screen.findByRole("radio", { name: "Points per statement" })).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Add statement" }));
    const fifth = screen.getByRole("textbox", { name: "Statement e text" });
    expect(fifth).toHaveFocus();
    await user.type(fifth, "Mệnh đề e");
    await user.click(within(screen.getByRole("group", { name: "Answer for statement e" })).getByRole("radio", { name: "True" }));

    await user.click(screen.getByRole("radio", { name: "By number of correct statements" }));
    await user.click(screen.getByRole("button", { name: "Save question" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith(`/questions/${id}`));
    expect(storedQuestion(id).body).toMatchObject({ scoringMethod: "COUNT_TABLE" });
    expect((storedQuestion(id).body as { statements: object[] }).statements).toHaveLength(5);
    expectNoPoints(storedQuestion(id).body);
  });

  it("y chua chon Dung/Sai thi chan luu", async () => {
    const user = userEvent.setup();
    const id = await seedTrueFalse(true);
    renderEn(<QuestionEditorView mode="edit" questionId={id} />);
    await user.click(await screen.findByRole("button", { name: "Add statement" }));
    await user.type(screen.getByRole("textbox", { name: "Statement e text" }), "Mệnh đề e");
    await user.click(screen.getByRole("button", { name: "Save question" }));
    expect(await screen.findByText("Choose True or False for this statement.")).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });
});
