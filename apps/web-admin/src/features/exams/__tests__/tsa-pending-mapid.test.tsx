import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { openStructure, putCalls, sectionsOf, type Wire } from "./subject-form-harness";
import { bootTsa, patchTsaReference, tsaTemplateWire } from "./tsa-payload-harness";

vi.mock(import("@/features/content/api"), async (importOriginal) => {
  const actual = await importOriginal();
  const { getContentReferenceFixture } = await import("@/test/fixtures/content-reference");
  const getContentReference = async (locale?: "vi" | "en") => patchTsaReference(await getContentReferenceFixture(locale), locale ?? "vi");
  return { ...actual, getContentReference, defaultContentApiDeps: { getContentReference } };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

/** Toán TSA (MT như Toán HSA, uniworkos 1764): bài đã tạo trước đó hoặc người soạn chọn Theo ma trận MAPID với quy tắc nguồn còn hai mã chưa có trên hệ thống. */
function pendingParts(): { parts: Wire[]; sectionId: string; ruleId: string } {
  const parts = structuredClone(tsaTemplateWire("TSA_SUBJECT_TOAN").structure.parts) as unknown as Wire[];
  const section = (parts[0]!.sections as Wire[])[0]!;
  const ruleId = "rule-pending-toan";
  section.mapidMode = "MATRIX";
  section.mapidRules = [
    {
      id: ruleId,
      type: "SOURCE",
      nodeIds: ["00000000-0000-7000-8200-000000000901"],
      unresolved: [
        { code: "0H9", name: "Vectơ" },
        { code: "2H5", name: "Hình Oxyz" },
      ],
    },
  ];
  return { parts, sectionId: section.id as string, ruleId };
}

describe("T13 AC-6 (TSA AC 31, 85) & UNI-1764: mặc định không giới hạn MAPID và mã MAPID chờ mapping ở bảng quy tắc", () => {
  it("mẫu TSA mở ra mặc định là Không giới hạn MAPID và không có quy tắc MAPID gắn sẵn (như HSA Toán)", async () => {
    const parts = structuredClone(tsaTemplateWire("TSA_FULL").structure.parts) as unknown as Wire[];
    const vanSectionId = ((parts[1]!.sections as Wire[])[0]!).id as string;
    bootTsa({ templateCode: "TSA_FULL", parts });
    openStructure(`?section=${vanSectionId}`);

    const allRadio = await screen.findByTestId("mapid-mode-all");
    expect(allRadio).toBeChecked();
    expect(screen.queryByTestId("mapid-rules-table")).toBeNull();
    expect(screen.queryByTestId("mapid-paused-note")).toBeNull();
  });
  it("hiện nhãn và từng mã chờ; bỏ một mã giữ mã còn lại, lưu PUT giữ mã chờ và nút đã chọn", async () => {
    const user = userEvent.setup();
    const { parts, sectionId, ruleId } = pendingParts();
    const { server } = bootTsa({ templateCode: "TSA_SUBJECT_TOAN", parts });
    openStructure(`?section=${sectionId}`);

    const pending = await screen.findByTestId(`mapid-rule-pending-${ruleId}`);
    expect(pending).toHaveTextContent("Chờ mapping (2 mã)");
    expect(pending).toHaveTextContent("0H9 – Vectơ");
    expect(pending).toHaveTextContent("2H5 – Hình Oxyz");

    await user.click(within(pending).getByRole("button", { name: "Bỏ mã 0H9" }));
    await waitFor(() => expect(screen.getByTestId(`mapid-rule-pending-${ruleId}`)).toHaveTextContent("Chờ mapping (1 mã)"));
    expect(screen.getByTestId(`mapid-rule-pending-${ruleId}`)).not.toHaveTextContent("0H9");

    await user.click(screen.getByRole("button", { name: "Tiếp tục: Thiết lập điểm" }));
    await waitFor(() => expect(putCalls(server)).toHaveLength(1));
    const saved = sectionsOf(putCalls(server)[0]!.body)[sectionId]!;
    const savedRule = (saved.mapidRules as Wire[]).find((item) => item.id === ruleId)!;
    expect(savedRule.unresolved).toEqual([{ code: "2H5", name: "Hình Oxyz" }]);
    expect(savedRule.type).toBe("SOURCE");
  });

  it("bỏ mã chờ cuối cùng của quy tắc không có nút nào thì bỏ hẳn quy tắc", async () => {
    const user = userEvent.setup();
    const { parts, sectionId, ruleId } = pendingParts();
    const rule = ((parts[0]!.sections as Wire[])[0]!.mapidRules as Wire[])[0]!;
    rule.nodeIds = [];
    rule.unresolved = [{ code: "2H5", name: "Hình Oxyz" }];
    const { server } = bootTsa({ templateCode: "TSA_SUBJECT_TOAN", parts });
    openStructure(`?section=${sectionId}`);

    const pending = await screen.findByTestId(`mapid-rule-pending-${ruleId}`);
    await user.click(within(pending).getByRole("button", { name: "Bỏ mã 2H5" }));
    await waitFor(() => expect(screen.queryByTestId(`mapid-rule-row-${ruleId}`)).toBeNull());

    await user.click(screen.getByRole("button", { name: "Tiếp tục: Thiết lập điểm" }));
    await waitFor(() => expect(putCalls(server)).toHaveLength(1));
    const saved = sectionsOf(putCalls(server)[0]!.body)[sectionId]!;
    expect(((saved.mapidRules as Wire[] | undefined) ?? []).some((item) => item.id === ruleId)).toBe(false);
  });
});
