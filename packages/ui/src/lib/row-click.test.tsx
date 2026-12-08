import { fireEvent, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getClickableRowProps, isInteractiveRowTarget } from "./row-click";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getClickableRowProps", () => {
  it("trả về đối tượng rỗng khi không có href", () => {
    expect(getClickableRowProps(undefined)).toEqual({});
    expect(getClickableRowProps(null)).toEqual({});
    expect(getClickableRowProps("   ")).toEqual({});
  });

  it("chuột trái vào ô chữ điều hướng bằng onNavigate hoặc kích hoạt thẻ <a> khớp trong dòng", () => {
    const onNavigate = vi.fn();
    const { rerender } = render(
      <table>
        <tbody>
          <tr {...getClickableRowProps("/users/1", { onNavigate })}>
            <td>
              <a href="/users/1">student01</a>
            </td>
            <td>Học viên 01</td>
          </tr>
        </tbody>
      </table>,
    );

    fireEvent.click(screen.getByText("Học viên 01"));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith("/users/1");

    const anchorClick = vi.fn((event: MouseEvent) => event.preventDefault());
    rerender(
      <table>
        <tbody>
          <tr {...getClickableRowProps("/users/1")}>
            <td>
              <a href="/users/1" onClick={(event) => anchorClick(event.nativeEvent)}>
                student01
              </a>
            </td>
            <td>Học viên 01</td>
          </tr>
        </tbody>
      </table>,
    );

    fireEvent.click(screen.getByText("Học viên 01"));
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });

  it("kích hoạt thẻ <a> để bộ chặn rời trang (capture click trên document như useUnsavedChangesGuard) chặn được", () => {
    const interceptedHrefs: string[] = [];
    const anchorClick = vi.fn((event: MouseEvent) => event.preventDefault());
    const captureGuard = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      event.preventDefault();
      event.stopPropagation();
      interceptedHrefs.push(anchor.getAttribute("href") ?? "");
    };
    document.addEventListener("click", captureGuard, true);

    try {
      render(
        <table>
          <tbody>
            <tr {...getClickableRowProps("/users/9")}>
              <td>
                <a href="/users/9" onClick={(event) => anchorClick(event.nativeEvent)}>
                  student09
                </a>
              </td>
              <td>Học viên 09</td>
            </tr>
          </tbody>
        </table>,
      );

      fireEvent.click(screen.getByText("Học viên 09"));
      expect(interceptedHrefs).toEqual(["/users/9"]);
      expect(anchorClick).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("click", captureGuard, true);
    }
  });

  it("Ctrl+click, Cmd+click và chuột giữa mở tab mới với noopener,noreferrer", () => {
    const onNavigate = vi.fn();
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);

    render(
      <table>
        <tbody>
          <tr {...getClickableRowProps("/users/5", { onNavigate })}>
            <td>
              <a href="/users/5">student05</a>
            </td>
            <td>Học viên 05</td>
          </tr>
        </tbody>
      </table>,
    );

    const cell = screen.getByText("Học viên 05");

    fireEvent.click(cell, { ctrlKey: true });
    expect(openSpy).toHaveBeenLastCalledWith("/users/5", "_blank", "noopener,noreferrer");

    fireEvent.click(cell, { metaKey: true });
    expect(openSpy).toHaveBeenLastCalledWith("/users/5", "_blank", "noopener,noreferrer");

    const middleDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 1 });
    cell.dispatchEvent(middleDown);
    expect(middleDown.defaultPrevented).toBe(true);

    fireEvent(cell, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
    expect(openSpy).toHaveBeenLastCalledWith("/users/5", "_blank", "noopener,noreferrer");
    expect(openSpy).toHaveBeenCalledTimes(3);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("không điều hướng khi bấm phần tử tương tác trong dòng hoặc phần tử dựng qua Portal", () => {
    const onNavigate = vi.fn();
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    const buttonClick = vi.fn();

    render(
      <table>
        <tbody>
          <tr {...getClickableRowProps("/users/5", { onNavigate })}>
            <td>
              <a href="/users/5" onClick={(event) => event.preventDefault()}>
                student05
              </a>
            </td>
            <td>
              <a href="/classes/9" onClick={(event) => event.preventDefault()}>
                LOP-A
              </a>
            </td>
            <td>
              <button type="button" onClick={buttonClick}>
                Thao tác
              </button>
              <input aria-label="Ghi chú" />
              <span role="checkbox" aria-checked="false">
                Chọn
              </span>
              <span data-row-click-ignore="">Vùng bỏ qua</span>
              {createPortal(<div data-testid="portaled-menu">Mục menu</div>, document.body)}
            </td>
          </tr>
        </tbody>
      </table>,
    );

    fireEvent.click(screen.getByRole("link", { name: "student05" }));
    fireEvent.click(screen.getByRole("link", { name: "LOP-A" }));
    fireEvent.click(screen.getByRole("button", { name: "Thao tác" }));
    fireEvent.click(screen.getByLabelText("Ghi chú"));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByText("Vùng bỏ qua"));
    fireEvent.click(screen.getByTestId("portaled-menu"));
    fireEvent(
      screen.getByRole("button", { name: "Thao tác" }),
      new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }),
    );

    expect(buttonClick).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("không điều hướng khi đang có vùng bôi chọn chữ hoặc Shift/Alt+click", () => {
    const onNavigate = vi.fn();
    render(
      <table>
        <tbody>
          <tr {...getClickableRowProps("/users/5", { onNavigate })}>
            <td>Học viên 05</td>
          </tr>
        </tbody>
      </table>,
    );
    const cell = screen.getByText("Học viên 05");

    vi.spyOn(window, "getSelection").mockReturnValue({
      isCollapsed: false,
      toString: () => "Học viên",
    } as Selection);
    fireEvent.click(cell);
    expect(onNavigate).not.toHaveBeenCalled();

    vi.spyOn(window, "getSelection").mockReturnValue({
      isCollapsed: true,
      toString: () => "",
    } as Selection);
    fireEvent.click(cell, { shiftKey: true });
    fireEvent.click(cell, { altKey: true });
    expect(onNavigate).not.toHaveBeenCalled();

    fireEvent.click(cell);
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("isInteractiveRowTarget phân biệt phần tử thường và phần tử tương tác nằm trong dòng", () => {
    render(
      <table>
        <tbody>
          <tr data-testid="row">
            <td>
              <span data-testid="plain">Chữ thường</span>
              <button type="button">
                <span data-testid="in-button">Xóa</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>,
    );
    const row = screen.getByTestId("row");
    expect(isInteractiveRowTarget(screen.getByTestId("plain"), row)).toBe(false);
    expect(isInteractiveRowTarget(screen.getByTestId("in-button"), row)).toBe(true);
    expect(isInteractiveRowTarget(document.body, row)).toBe(true);
  });
});
