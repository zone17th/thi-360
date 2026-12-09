import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { StatusFilterTabs } from "./status-filter-tabs";

const OPTIONS = [
  { value: null, label: "Tất cả", count: 1200 },
  { value: "DRAFT", label: "Nháp", count: 3 },
  { value: "PUBLISHED", label: "Đang bán" },
] as const;

describe("StatusFilterTabs (UNI-3056)", () => {
  const originalResizeObserver = globalThis.ResizeObserver;

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
  });

  it("là nhóm radio có legend, hiện số đếm khi có và báo giá trị khi chọn", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <StatusFilterTabs legend="Trạng thái" options={OPTIONS} value={null} onChange={onChange} />,
    );

    const group = screen.getByRole("group", { name: "Trạng thái" });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(new Set(radios.map((radio) => radio.getAttribute("name"))).size).toBe(1);
    expect(within(group).getByRole("radio", { name: /^Tất cả\s*1\.200$/ })).toBeChecked();
    expect(within(group).getByRole("radio", { name: /^Nháp\s*3$/ })).not.toBeChecked();
    expect(within(group).getByRole("radio", { name: "Đang bán" })).not.toBeChecked();

    await user.click(within(group).getByRole("radio", { name: /^Nháp/ }));
    expect(onChange).toHaveBeenLastCalledWith("DRAFT");
  });

  it("giữ data-ready=true khi đổi tab mà không bị ResizeObserver hủy chuyển động, chỉ tắt khi khung đổi cỡ", () => {
    let observerCallback: ResizeObserverCallback | null = null;
    let observeCalls = 0;

    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        observerCallback = cb;
      }
      observe() {
        observeCalls += 1;
        // Mô phỏng hành vi thật của trình duyệt: bắn callback ngay sau observe().
        observerCallback?.([], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    }

    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    const { container, rerender } = renderWithProviders(
      <StatusFilterTabs legend="Trạng thái" options={[...OPTIONS]} value={null} onChange={() => {}} />,
    );
    const list = container.querySelector<HTMLDivElement>("[class*='group/tabs']")!;
    const pill = container.querySelector<HTMLSpanElement>("[data-tab-indicator]")!;
    const labels = Array.from(container.querySelectorAll("label"));

    let listWidth = 320;
    Object.defineProperty(list, "offsetWidth", { get: () => listWidth, configurable: true });
    Object.defineProperty(list, "offsetHeight", { get: () => 48, configurable: true });
    labels.forEach((label, index) => {
      Object.defineProperty(label, "offsetLeft", { value: 4 + index * 100, configurable: true });
      Object.defineProperty(label, "offsetTop", { value: 4, configurable: true });
      Object.defineProperty(label, "offsetWidth", { value: 96, configurable: true });
      Object.defineProperty(label, "offsetHeight", { value: 40, configurable: true });
    });

    // Lần đầu đo hợp lệ khi ResizeObserver thông báo (từ 0 sang 320px): không chạy hiệu ứng tải lần đầu.
    act(() => {
      observerCallback?.([], {} as ResizeObserver);
    });
    expect(pill).toHaveAttribute("data-ready", "false");
    expect(pill.style.transform).toMatch(/^translate3d\(4px,\s*4px,\s*0(px)?\)$/);

    // Đổi tab (cùng mảng options mới): ResizeObserver không bị đăng ký lại và pill bật data-ready="true".
    const observeBeforeSwitch = observeCalls;
    rerender(
      <StatusFilterTabs legend="Trạng thái" options={[...OPTIONS]} value="DRAFT" onChange={() => {}} />,
    );
    expect(observeCalls).toBe(observeBeforeSwitch);
    expect(pill).toHaveAttribute("data-ready", "true");
    expect(pill.style.transform).toMatch(/^translate3d\(104px,\s*4px,\s*0(px)?\)$/);

    // Khi khung đổi kích thước thật (responsive): đặt lại tức thời không trượt ngang lệch hàng.
    listWidth = 220;
    act(() => {
      observerCallback?.([], {} as ResizeObserver);
    });
    expect(pill).toHaveAttribute("data-ready", "false");
  });
});
