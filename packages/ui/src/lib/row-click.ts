import type { MouseEventHandler } from "react";

const INTERACTIVE_ROW_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  "[role='button']",
  "[role='link']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='switch']",
  "[role='menuitem']",
  "[role='menuitemcheckbox']",
  "[role='menuitemradio']",
  "[role='option']",
  "[role='combobox']",
  "[role='tab']",
  "[contenteditable='true']",
  "[contenteditable='']",
  "[data-row-click-ignore]",
].join(",");

/**
 * Kiểm tra đích của sự kiện chuột có nằm trên phần tử tương tác trong dòng (hoặc ngoài DOM của dòng, ví dụ
 * menu/hộp thoại dựng qua React Portal) hay không. Nếu đúng thì bấm dòng không được điều hướng.
 */
export function isInteractiveRowTarget(target: EventTarget | null, row: HTMLElement): boolean {
  const element =
    target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  if (!element || !row.contains(element)) return true;
  const interactive = element.closest(INTERACTIVE_ROW_SELECTOR);
  return Boolean(interactive && row.contains(interactive));
}

function hasTextSelection(): boolean {
  if (typeof window === "undefined") return false;
  const selection = window.getSelection();
  return Boolean(selection && !selection.isCollapsed && selection.toString().length > 0);
}

function findRowAnchor(row: HTMLElement, href: string): HTMLAnchorElement | null {
  const anchors = row.querySelectorAll<HTMLAnchorElement>("a[href]");
  for (const anchor of anchors) {
    if (anchor.getAttribute("href") === href) return anchor;
  }
  if (typeof window !== "undefined") {
    try {
      const resolved = new URL(href, window.location.href).href;
      for (const anchor of anchors) {
        if (anchor.href === resolved) return anchor;
      }
    } catch {
      // Malformed href: skip resolved URL fallback.
    }
  }
  return null;
}

function openHrefInNewTab(href: string) {
  if (typeof window !== "undefined") {
    window.open(href, "_blank", "noopener,noreferrer");
  }
}

function navigateRowHref(row: HTMLElement, href: string, onNavigate?: (href: string) => void) {
  if (onNavigate) {
    onNavigate(href);
    return;
  }
  const anchor = findRowAnchor(row, href);
  if (anchor) {
    anchor.click();
    return;
  }
  if (typeof window !== "undefined") {
    window.location.assign(href);
  }
}

export type ClickableRowOptions = {
  /** Ghi đè hành vi điều hướng chuột trái; mặc định kích hoạt thẻ `<a href>` khớp trong dòng. */
  onNavigate?: (href: string) => void;
};

export type ClickableRowProps = {
  onClick?: MouseEventHandler<HTMLTableRowElement>;
  onMouseDown?: MouseEventHandler<HTMLTableRowElement>;
  onAuxClick?: MouseEventHandler<HTMLTableRowElement>;
};

/**
 * Tạo các handler chuột cho `<tr>` có trang chi tiết (DESIGN.md mục 5.9):
 * - Chuột trái vào vùng trống/ô chữ: điều hướng như liên kết tên của dòng.
 * - Ctrl/Cmd+click hoặc chuột giữa: mở tab mới (`noopener,noreferrer`).
 * - Bấm vào phần tử tương tác trong dòng (nút, liên kết khác, checkbox, menu, ô nhập, chip hành động) hoặc
 *   khi đang bôi chọn chữ: không điều hướng.
 * - Không thêm `tabIndex` hay đổi vai trò của `<tr>`; liên kết tên trong dòng giữ vai trò đích focus duy nhất.
 */
export function getClickableRowProps(
  href: string | null | undefined,
  options?: ClickableRowOptions,
): ClickableRowProps {
  const targetHref = href?.trim();
  if (!targetHref) return {};

  return {
    onClick: (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.shiftKey) return;
      if (isInteractiveRowTarget(event.target, event.currentTarget)) return;
      if (hasTextSelection()) return;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        openHrefInNewTab(targetHref);
        return;
      }
      navigateRowHref(event.currentTarget, targetHref, options?.onNavigate);
    },
    onMouseDown: (event) => {
      // Chặn chế độ tự cuộn khi bấm chuột giữa trên nền dòng để `auxclick` mở tab mới như liên kết.
      if (event.button !== 1) return;
      if (isInteractiveRowTarget(event.target, event.currentTarget)) return;
      event.preventDefault();
    },
    onAuxClick: (event) => {
      if (event.defaultPrevented || event.button !== 1) return;
      if (isInteractiveRowTarget(event.target, event.currentTarget)) return;
      event.preventDefault();
      openHrefInNewTab(targetHref);
    },
  };
}
