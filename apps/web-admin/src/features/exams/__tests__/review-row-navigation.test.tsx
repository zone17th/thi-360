import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EXAM_ID } from "./fake-exams-server";
import { renderWithProviders } from "@/test/render";
import { getExamStructure } from "../api";
import { ExamStructureView } from "../components/exam-structure-view";
import { EXAMS_QUERY_KEYS } from "../keys";
import { boot, openStructure, STRUCTURE, wireBlock, wirePart, wireSection } from "./subject-form-harness";
import { bootTsa, patchTsaReference } from "./tsa-payload-harness";

vi.mock(import("@/features/content/api"), async (importOriginal) => {
  const actual = await importOriginal();
  const { getContentReferenceFixture } = await import("@/test/fixtures/content-reference");
  const getContentReference = async (locale?: "vi" | "en") => patchTsaReference(await getContentReferenceFixture(locale), locale);
  return { ...actual, getContentReference, defaultContentApiDeps: { getContentReference } };
});

const rowLink = (section: string, row: string) => `?section=${section}&row=${encodeURIComponent(row)}&from=review`;
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const anchor = (id: string) => document.querySelector<HTMLElement>(`[data-form-row="${id}"]`);

// Danh sách môn bên trái cũng cuộn nút đang chọn, độc lập với đích trong bảng.
function recordScrollTargets(selector: string) {
  const targets: Element[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    if (this.closest(selector)) targets.push(this);
  });
  return targets;
}

describe("Mở chỗ lỗi từ bước 4", () => {
  it("không đặt tiêu điểm vào dòng trong bản đệm cũ khi GET /structure đang làm mới", async () => {
    const { server, state } = boot();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(EXAMS_QUERY_KEYS.structure(EXAM_ID), await getExamStructure(EXAM_ID));
    state.parts = [wirePart([wireSection("sec-van", "VAN", [wireBlock("remaining")])])];
    server.hold("GET", STRUCTURE);
    window.history.replaceState(null, "", `/exams/${EXAM_ID}/structure${rowLink("sec-van", "van-r2")}`);
    renderWithProviders(<ExamStructureView examId={EXAM_ID} />, { client });
    try {
      await waitFor(() => {
        expect(client.getQueryData(EXAMS_QUERY_KEYS.templates())).toBeDefined();
        expect(client.isFetching()).toBe(1);
      });
      expect(anchor("van-r2")).toBeNull();
    } finally {
      server.release("GET", STRUCTURE);
    }
    expect(await screen.findByText("Dòng được báo ở lần kiểm trước không còn trong cấu trúc hiện tại.")).toBeVisible();
    expect(anchor("remaining")).toBeInTheDocument();
  });

  it.each(["POSITION", "CUSTOM"] as const)("đợi dữ liệu, cuộn đúng một lần và đặt tiêu điểm ở đúng dòng Toán TSA (%s)", async (layoutMode) => {
    const scrolled = recordScrollTargets("[data-form-row]");
    const rows = Array.from({ length: 20 }, (_, i) =>
      wireBlock(`r-${i}`, { name: `Câu ${i + 1}`, positionRow: layoutMode === "POSITION", questionCount: 1 }),
    );
    bootTsa({ parts: [wirePart([wireSection("toan", "TOAN", rows, { layoutMode })])] });
    openStructure(rowLink("toan", "r-17"));

    await waitFor(() => expect(anchor("r-17")?.contains(document.activeElement)).toBe(true));
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]).toBe(anchor("r-17"));
    expect(anchor("r-17")).toHaveAttribute("data-review-highlight");
    expect(anchor("r-0")).not.toHaveAttribute("data-review-highlight");
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(anchor("r-17")).not.toHaveAttribute("data-review-highlight");
  });

  it("chỉ cuộn một lần tới ô nhập đúng chuyên đề và độ khó", async () => {
    const scrolled = recordScrollTargets("[data-tsa-topic-matrix]");
    const { template } = bootTsa({ templateCode: "TSA_SUBJECT_HOA" });
    const section = template.structure.parts?.[0]?.sections?.[0];
    const topicId = section?.topicMatrix?.find((topic) => topic.cells?.some((cell) => cell.difficultyCode === "TH"))?.id;
    if (!section?.id || !topicId) throw new Error("Mẫu TSA môn Hóa thiếu ô Thông hiểu.");
    const field = `topicMatrix:${topicId}:TH`;
    openStructure(`?section=${section.id}&field=${encodeURIComponent(field)}&from=review`);

    const input = await waitFor(() => {
      const target = document.querySelector(`[data-form-field="${field}"] input`);
      expect(target).toHaveFocus();
      return target;
    });
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]).toBe(input);
  });

  it("dùng sectionId và blockId trong nhánh, kể cả sau popstate", async () => {
    const option = (id: string) => ({
      id, kind: "BRANCH", code: id, name: id,
      sections: [wireSection(`s-${id}`, "VAN", [wireBlock(`b-${id}`, { name: "Cùng tên" })])],
    });
    boot({ parts: [wirePart([], { participation: { mode: "CHOICE", choose: 1 }, options: [option("a"), option("b")] })] });
    openStructure(rowLink("s-b", "b-b"));
    await waitFor(() => expect(anchor("b-b")?.contains(document.activeElement)).toBe(true));
    act(() => {
      window.history.replaceState(null, "", `/exams/${EXAM_ID}/structure${rowLink("s-a", "b-a")}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await waitFor(() => expect(anchor("b-a")?.contains(document.activeElement)).toBe(true));
  });

  it("giữ đúng môn và báo ngắn khi dòng không còn sau lần kiểm", async () => {
    boot();
    openStructure(rowLink("sec-van", "removed"));
    await waitFor(() => expect(anchor("van-r1")).toBeInTheDocument());
    expect(await screen.findByText("Dòng được báo ở lần kiểm trước không còn trong cấu trúc hiện tại.")).toBeVisible();
    expect(document.querySelector("[data-review-highlight]")).toBeNull();
  });

  it("định vị được cả dòng nằm trực tiếp ở lựa chọn, không có môn con để mở", async () => {
    boot({ parts: [wirePart([], { participation: { mode: "CHOICE", choose: 1 },
      options: [{ id: "o", kind: "BRANCH", code: "O", name: "Nhánh O", sections: [], blocks: [wireBlock("direct")] }] })] });
    openStructure("?section=o%3Ablocks&part=part-1&option=o&row=direct&from=review");
    await waitFor(() => expect(anchor("direct")).toHaveFocus());
  });
});
