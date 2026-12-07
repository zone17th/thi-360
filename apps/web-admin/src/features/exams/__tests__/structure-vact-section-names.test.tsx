import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { boot, openStructure, wireBlock, wirePart, wireSection } from "./subject-form-harness";

vi.mock(import("@/features/content/api"), async (importOriginal) => {
  const actual = await importOriginal();
  const { getContentReferenceFixture: getContentReference } = await import("@/test/fixtures/content-reference");
  return { ...actual, getContentReference, defaultContentApiDeps: { getContentReference } };
});

const routerMock = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routerMock }));

const competency = (code: string) => ({ knowledgeScope: { nodeIds: [], competencyCodes: [code] } });
/** Phần Tư duy khoa học của V-ACT: hai mục cùng môn SCIENTIFIC_THINKING, tách bằng năng lực. */
const thinkingPart = () =>
  wirePart(
    [
      wireSection("sec-logic", "SCIENTIFIC_THINKING", [wireBlock("logic", { questionType: "QUESTION_SET", questionCount: 12 })], competency("VACT-TD-LOGIC")),
      wireSection("sec-sl", "SCIENTIFIC_THINKING", [wireBlock("sl", { questionType: "QUESTION_SET", questionCount: 18 })], competency("VACT-TD-SL")),
    ],
    { name: "Tư duy khoa học" },
  );

describe("uniworkos 1768 · bước 2 V-ACT: hai mục của Tư duy khoa học mang tên phần con chi tiết nhất", () => {
  it("cây cấu trúc hiện Logic và phân tích số liệu, Suy luận khoa học thay cho hai lần tên môn", async () => {
    boot({ kind: "VACT", parts: [thinkingPart()] });
    openStructure();
    expect((await screen.findAllByText(/Logic và phân tích số liệu/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Suy luận khoa học/).length).toBeGreaterThan(0);
  });
});
