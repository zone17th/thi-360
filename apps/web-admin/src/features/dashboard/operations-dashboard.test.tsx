import { screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { OperationsDashboard } from "./operations-dashboard";
import * as reports from "./report-api";
import * as grades from "@/features/grading/api";
import * as orders from "@/features/orders/api";

afterEach(() => {
  vi.restoreAllMocks();
});
it("shows the real grading queue to a grader without requesting financial or attempt data", async () => {
  const attempts = vi.spyOn(reports, "attemptReport");
  const receipts = vi.spyOn(reports, "receiptReport");
  const attention = vi.spyOn(orders, "getAdminOrderAttentionSummary");
  vi.spyOn(grades, "getGradingItemCounts").mockResolvedValue({
    waiting: 12,
    inProgress: 2,
    done: 3,
    total: 17,
  });
  renderWithProviders(<OperationsDashboard permissions={new Set(["GRADING.VIEW"])} />);
  const queue = await screen.findByRole("link", { name: /Câu tự luận chờ chấm.*12/ });
  expect(queue).toHaveAttribute("href", "/grading?state=WAITING");
  expect(screen.queryByText("Giá trị đơn đã thu")).not.toBeInTheDocument();
  expect(attempts).not.toHaveBeenCalled();
  expect(receipts).not.toHaveBeenCalled();
  expect(attention).not.toHaveBeenCalled();
});

it("removes operation links when the current session loses the destination scope or read permission", () => {
  const permissions = new Set(["SUPPORT.VIEW", "REPORT.EXPORT"]);
  const entries = new Set(["desk", "reports"] as const);
  const { rerender } = renderWithProviders(<OperationsDashboard permissions={permissions} entries={entries} />);
  expect(screen.getByRole("link", { name: "Hỗ trợ" })).toHaveAttribute("href", "/support");
  expect(screen.queryByRole("link", { name: "Báo cáo" })).not.toBeInTheDocument();
  rerender(<OperationsDashboard permissions={permissions} />);
  expect(screen.queryByRole("link", { name: "Hỗ trợ" })).not.toBeInTheDocument();
  rerender(<OperationsDashboard permissions={new Set()} entries={entries} />);
  expect(screen.queryByRole("navigation", { name: "Vận hành" })).not.toBeInTheDocument();
});
