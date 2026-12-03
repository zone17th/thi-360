import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { touchFieldText } from "@/lib/styles";
import en from "@/messages/en.json";
import { renderWithProviders } from "@/test/render";
import { FormatFolio } from ".";
import { SampleDiagram } from "./diagrams";

const panel = () => within(screen.getByRole("tabpanel"));

afterEach(() => vi.unstubAllGlobals());

describe("FormatFolio", () => {
  it("links tabs and panels, transfers focus before hiding a sheet, and wraps from either end", async () => {
    const user = userEvent.setup();
    renderWithProviders(<FormatFolio />);
    const list = screen.getByRole("tablist", { name: "Ba hình thức luyện thi" });
    const tabs = within(list);
    const full = tabs.getByRole("tab", { name: "Đề đầy đủ" });
    const part = tabs.getByRole("tab", { name: "Theo phần" });
    const subject = tabs.getByRole("tab", { name: "Theo môn" });
    const fullSheet = screen.getByRole("tabpanel", { name: "Đề đầy đủ" });

    await user.tab();
    expect(full).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(subject).toHaveFocus();
    const physics = screen.getByRole("tabpanel", { name: "Theo môn" });
    expect(physics.id).toBe(subject.getAttribute("aria-controls"));
    expect(physics).toHaveAttribute("aria-labelledby", subject.id);
    await waitFor(() => expect(panel().getByRole("heading", { name: "Vật lí" })).toBeVisible());
    expect(panel().getByText("Thời lượng do từng bài thi quy định.")).toBeVisible();
    expect(panel().getByText("1 câu")).toBeVisible();

    await user.keyboard("{ArrowDown}");
    expect(full).toHaveFocus();
    expect(physics).toHaveAttribute("inert");
    expect(physics).toHaveAttribute("aria-hidden", "true");
    await waitFor(() => expect(panel().getByText("50 câu · 75 phút")).toBeVisible());
    await user.keyboard("{End}{ArrowLeft}");
    expect(part).toHaveFocus();
    expect(tabs.getAllByRole("tab").filter((tab) => tab.tabIndex === 0)).toEqual([part]);
    // user-event does not model inert while an outgoing sheet is still painted.
    await waitFor(() => expect(fullSheet).toHaveStyle({ visibility: "hidden" }));
    await user.tab();
    expect(screen.getByRole("tabpanel")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(full).toHaveFocus();
  });

  it("keeps choices and feedback on each paper, and checks decimal text without accepting exponents or junk", async () => {
    const user = userEvent.setup();
    renderWithProviders(<FormatFolio />, { locale: "en", messages: en });
    const choose = async (name: string) => {
      await user.click(screen.getByRole("tab", { name }));
      await waitFor(() => expect(screen.getByRole("tabpanel")).toHaveStyle({ opacity: "1" }));
    };
    await user.click(panel().getByRole("button", { name: /A\s*12/ }));
    expect(panel().getByText("Not quite. Try again.")).toBeVisible();
    await user.click(panel().getByRole("button", { name: /C\s*17/ }));
    expect(panel().getByText("Correct. u₅ = 3 × 5 + 2 = 17.")).toBeVisible();

    await choose("By section");
    const input = panel().getByRole("textbox", { name: "Students" });
    const check = panel().getByRole("button", { name: "Check" });
    await user.click(check);
    expect(input).toBeInvalid();
    expect(panel().queryByText(/Correct\./)).not.toBeInTheDocument();
    await user.type(input, "17e0{Enter}");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(panel().getByText("Not quite. Try again.")).toBeVisible();
    await user.clear(input);
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(panel().queryByText("Not quite. Try again.")).not.toBeInTheDocument();
    await user.type(input, " 17,00 {Enter}");
    expect(panel().getByText("Correct. 68 / 4 = 17 students.")).toBeVisible();

    await choose("By subject");
    expect(panel().getByRole("img", { name: /12 V source and a 6 Ω resistor/ })).toBeVisible();
    await user.click(panel().getByRole("button", { name: /B\s*2 A/ }));
    expect(panel().getByText("Correct. I = 12 / 6 = 2 A.")).toBeVisible();
    await choose("Full exam");
    expect(panel().getByRole("button", { name: /C\s*17/ })).toHaveAttribute("aria-pressed", "true");
    expect(panel().getByText("Correct. u₅ = 3 × 5 + 2 = 17.")).toBeVisible();
    await choose("By section");
    expect(panel().getByRole("textbox")).toHaveValue(" 17,00 ");
    expect(panel().getByText("Correct. 68 / 4 = 17 students.")).toBeVisible();
  });

  it("uses discrete sheets with reduced motion; cancelled or vertical touch never commits a turn", () => {
    const nativeMatch = window.matchMedia;
    vi.stubGlobal("matchMedia", (query: string) => ({ ...nativeMatch(query), matches: query.includes("reduced-motion") }));
    renderWithProviders(<FormatFolio />);
    const list = screen.getByRole("tablist");
    const title = panel().getByRole("heading", { name: "Đề thi tổng hợp" });
    const start = { pointerId: 4, pointerType: "touch", isPrimary: true, button: 0, clientX: 150, clientY: 90 };

    fireEvent.pointerDown(title, start);
    fireEvent.pointerMove(title, { ...start, clientX: 65 });
    expect(within(list).getByRole("tab", { selected: true })).toHaveTextContent("Đề đầy đủ");
    fireEvent.pointerCancel(title, start);
    expect(panel().getByRole("heading", { name: "Đề thi tổng hợp" })).toBeVisible();

    fireEvent.pointerDown(title, start);
    fireEvent.pointerMove(title, { ...start, clientX: 65 });
    fireEvent.pointerDown(title, { ...start, pointerId: 5, isPrimary: false });
    fireEvent.pointerUp(title, { ...start, clientX: 65 });
    expect(within(list).getByRole("tab", { selected: true })).toHaveTextContent("Đề đầy đủ");

    fireEvent.pointerDown(title, start);
    fireEvent.pointerUp(title, { ...start, clientY: 150 });
    expect(within(list).getByRole("tab", { selected: true })).toHaveTextContent("Đề đầy đủ");
    fireEvent.pointerDown(title, start);
    fireEvent.pointerUp(title, { ...start, clientX: 65 });
    expect(within(list).getByRole("tab", { selected: true })).toHaveTextContent("Theo phần");
    expect(screen.getByRole("tabpanel")).toHaveStyle({ visibility: "visible", opacity: "1" });
    expect(title.closest('[role="tabpanel"]')).toHaveStyle({ visibility: "hidden", opacity: "0" });
    // The text input owns its arrow keys and is not a swipe handle.
    const input = panel().getByRole("textbox");
    fireEvent.keyDown(input, { key: "ArrowRight" });
    fireEvent.pointerDown(input, start);
    fireEvent.pointerUp(input, { ...start, clientX: 65 });
    expect(within(list).getByRole("tab", { selected: true })).toHaveTextContent("Theo phần");
  });

  it("keeps the chosen paper through focus scrolling, then follows a genuine wheel turn", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    vi.stubGlobal("scrollY", 0);
    renderWithProviders(<FormatFolio />);
    const list = screen.getByRole("tablist");
    const full = within(list).getByRole("tab", { name: "Đề đầy đủ" });
    const part = within(list).getByRole("tab", { name: "Theo phần" });
    const track = screen.getByRole("region", { name: "Ba hình thức luyện thi" }).firstElementChild!;
    vi.spyOn(track.firstElementChild as HTMLElement, "offsetHeight", "get").mockReturnValue(500);
    vi.spyOn(track.lastElementChild as HTMLElement, "offsetHeight", "get").mockReturnValue(400);
    fireEvent.resize(window);

    fireEvent.click(full);
    const answer = panel().getByRole("button", { name: /C\s*17/ });
    answer.focus();
    fireEvent.click(answer);
    // Revealing an answer can scroll by more than a full sheet's stride.
    vi.stubGlobal("scrollY", 223);
    fireEvent.scroll(window);
    expect(full).toHaveAttribute("aria-selected", "true");
    expect(answer).toHaveFocus();
    expect(answer).toHaveAttribute("aria-pressed", "true");

    fireEvent.wheel(window, { deltaY: 200 });
    vi.stubGlobal("scrollY", 423);
    fireEvent.scroll(window);
    expect(part).toHaveAttribute("aria-selected", "true");
    // Assistive tools can focus a tab independently of the selected sheet.
    full.focus();
    fireEvent.keyDown(full, { key: "ArrowRight" });
    expect(part).toHaveFocus();
    expect(part).toHaveAttribute("aria-selected", "true");
  });

  it("renders every diagram label with fill=currentColor and a light SVG color token across all three sheets", () => {
    const lightInks = new Set(["var(--art-paper)", "var(--art-glow)", "var(--art-soft)"]);
    for (const format of ["full", "part", "subject"] as const) {
      const { container, unmount } = renderWithProviders(<SampleDiagram format={format} label={format} />);
      const svg = container.querySelector("svg")!;
      const texts = Array.from(svg.querySelectorAll("text"));
      expect(texts.length).toBeGreaterThan(0);
      for (const text of texts) {
        expect(text).toHaveAttribute("fill", "currentColor");
        const colorHolder = text.closest("[style]") as SVGElement | null;
        expect(colorHolder).not.toBeNull();
        expect(svg.contains(colorHolder)).toBe(true);
        expect(lightInks.has(colorHolder!.style.color)).toBe(true);
      }
      unmount();
    }
  });

  it("gives the By section sample input touchFieldText so touch browsers do not zoom on focus", async () => {
    const user = userEvent.setup();
    renderWithProviders(<FormatFolio />);
    await user.click(screen.getByRole("tab", { name: "Theo phần" }));
    const input = panel().getByRole("textbox", { name: "Số học sinh" });
    expect(input).toHaveClass(...touchFieldText.split(" "));
  });
});
