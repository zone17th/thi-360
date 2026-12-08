import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionEditorView } from "../components/question-editor-view";
import { renderEn, rich, seedQuestion, storedQuestion } from "./editor-test-kit";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/questions/new",
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  navigation.push.mockReset();
});

/** 3 mục trái, 4 lựa chọn phải (một lựa chọn dư). Câu không mang điểm (UNI-3061). `rightOf` đổi lựa chọn đúng của từng mục. */
function seedMatching(rightOf: [string, string, string] = ["r1", "r2", "r3"]) {
  return seedQuestion("MATCHING", (values) => {
    values.body.left = [
      { id: "l1", content: "Việt Nam", rightId: rightOf[0] },
      { id: "l2", content: "Nhật Bản", rightId: rightOf[1] },
      { id: "l3", content: "Pháp", rightId: rightOf[2] },
    ];
    values.body.right = [
      { id: "r1", content: "Hà Nội" },
      { id: "r2", content: "Tokyo" },
      { id: "r3", content: "Paris" },
      { id: "r4", content: "Dương" },
    ];
  });
}

describe("trinh soan Ghep doi", () => {
  it("hai cot khac so muc: dem lua chon du khi them, xoa cap; khong co o diem cap (UNI-3061)", async () => {
    const user = userEvent.setup();
    const id = await seedMatching();
    renderEn(<QuestionEditorView mode="edit" questionId={id} />);

    expect(await screen.findByText("Left column: 3 items; right column: 4 choices (1 spare).")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Pair points" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Points total/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add pair" }));
    // Cặp mới chưa chọn lựa chọn đúng nên lựa chọn thứ tư vẫn dư.
    expect(screen.getByText("Left column: 4 items; right column: 4 choices (1 spare).")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete pair 4" }));
    expect(screen.getByText("Left column: 3 items; right column: 4 choices (1 spare).")).toBeInTheDocument();
  });

  it("xoa lua chon dang la dap an thi muc do phai chon lai, luu khong duoc cho toi khi chon", async () => {
    const user = userEvent.setup();
    const id = await seedMatching();
    renderEn(<QuestionEditorView mode="edit" questionId={id} />);
    const section = (await screen.findByRole("heading", { name: "Matching pairs" })).closest("section");
    if (!section) throw new Error("no matching section");
    const choices = within(section).getAllByRole("combobox", { name: /^Correct choice/ });
    // Chữ cái và nội dung là hai phần tử cạnh nhau (khoảng cách bằng CSS), nên chữ thô không có dấu cách ở giữa.
    expect(choices[0]).toHaveTextContent(/^A\.\s*Hà Nội$/);

    await user.click(within(section).getByRole("button", { name: "Delete choice A" }));
    expect(within(section).getAllByRole("combobox", { name: /^Correct choice/ })[0]).toHaveTextContent("Select");
    expect(within(section).getByText("Left column: 3 items; right column: 3 choices (1 spare).")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save question" }));
    expect(await screen.findByText("Choose the correct choice for this item.")).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();

    await user.click(within(section).getAllByRole("combobox", { name: /^Correct choice/ })[0]!);
    await user.click(await screen.findByRole("option", { name: "C. Dương" }));
    await user.click(screen.getByRole("button", { name: "Save question" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith(`/questions/${id}`));
    expect(storedQuestion(id).body).toMatchObject({
      type: "MATCHING",
      left: [{ id: "l1" }, { id: "l2" }, { id: "l3" }],
      right: [{ id: "r2" }, { id: "r3" }, { id: "r4" }],
      pairs: [
        { leftId: "l1", rightId: "r4" },
        { leftId: "l2", rightId: "r2" },
        { leftId: "l3", rightId: "r3" },
      ],
    });
    expect(storedQuestion(id).body).toMatchObject({ type: "MATCHING" });
    if (storedQuestion(id).body.type === "MATCHING") {
      expect((storedQuestion(id).body as { pairs: object[] }).pairs.every((pair) => !("points" in pair))).toBe(true);
    }
  });

  it("lua chon dung mot lan khong gan cho hai muc, bat dung lai thi luu duoc", async () => {
    const user = userEvent.setup();
    const id = await seedMatching(["r1", "r1", "r3"]);
    renderEn(<QuestionEditorView mode="edit" questionId={id} />);
    await user.click(await screen.findByRole("button", { name: "Save question" }));
    expect(
      await screen.findByText(
        "This choice is already assigned to another item. Turn on “A choice can be used for several items” or pick another choice.",
      ),
    ).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: "A choice can be used for several items" }));
    await user.click(screen.getByRole("button", { name: "Save question" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith(`/questions/${id}`));
    expect(storedQuestion(id).body).toMatchObject({
      reuseRight: true,
      pairs: [{ rightId: "r1" }, { rightId: "r1" }, { rightId: "r3" }],
    });
    expect(storedQuestion(id).body).not.toHaveProperty("shuffleLeft");
    expect(storedQuestion(id).body).not.toHaveProperty("shuffleRight");
  });

  it("cau moi co hai cap trong; luu nhap bao loi tung o", async () => {
    const user = userEvent.setup();
    renderEn(<QuestionEditorView mode="create" type="MATCHING" />);
    expect(await screen.findByText("Left column: 2 items; right column: 2 choices (0 spare).")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findAllByText("Enter the left column item.")).toHaveLength(2);
    expect(screen.getAllByText("Enter the choice text or delete the choice.")).toHaveLength(2);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("lựa chọn đúng không hiển thị thẻ HTML thô của nội dung cột phải (UNI-1726 / UNI-2835)", async () => {
    const user = userEvent.setup();
    renderEn(<QuestionEditorView mode="create" type="MATCHING" />);
    const choiceA = await screen.findByRole("textbox", { name: "Choice A" });
    const choiceB = screen.getByRole("textbox", { name: "Choice B" });
    rich(choiceA).set("<p>tôi chịu</p>");
    rich(choiceB).set("<p><strong>chịu</strong> phần 2</p>");

    const combobox = screen.getAllByRole("combobox", { name: /^Correct choice/ })[0]!;
    await user.click(combobox);
    const optA = await screen.findByRole("option", { name: "A. tôi chịu" });
    const optB = screen.getByRole("option", { name: "B. chịu phần 2" });
    expect(optA).not.toHaveTextContent("<p>");
    expect(optB).not.toHaveTextContent("<p>");
    expect(optB).not.toHaveTextContent("<strong>");

    await user.click(optA);
    expect(combobox).toHaveTextContent(/^A\.\s*tôi chịu$/);
    expect(combobox).not.toHaveTextContent("<p>");
  });
});
