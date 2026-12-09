import { act, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MOTION_DURATION_FAST_MS,
  MOTION_DURATION_SPRING_SMOOTH_MS,
  SORTABLE_SMOOTH_TRANSITION,
  useListFlip,
} from "@/lib/motion";
import { StepTransition } from "./step-transition";

describe("StepTransition", () => {
  it("does not animate on initial render, then animates forward or backward by stepIndex", () => {
    const { container, rerender } = render(
      <StepTransition stepKey="general" stepIndex={0}>
        <p>Bước 1</p>
      </StepTransition>,
    );
    let wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute("data-step-direction", "none");
    expect(wrapper.className).not.toContain("admin-step-in-");

    rerender(
      <StepTransition stepKey="structure" stepIndex={1}>
        <p>Bước 2</p>
      </StepTransition>,
    );
    wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute("data-step-direction", "forward");
    expect(wrapper.className).toContain("admin-step-in-forward");

    rerender(
      <StepTransition stepKey="general" stepIndex={0}>
        <p>Bước 1</p>
      </StepTransition>,
    );
    wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute("data-step-direction", "backward");
    expect(wrapper.className).toContain("admin-step-in-backward");
  });
});

describe("useListFlip & SORTABLE_SMOOTH_TRANSITION", () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("exports smooth spring transition for @dnd-kit/sortable", () => {
    expect(SORTABLE_SMOOTH_TRANSITION).toEqual({
      duration: MOTION_DURATION_SPRING_SMOOTH_MS,
      easing: "var(--ease-spring-smooth)",
    });
  });

  it("runs FLIP translate on reorder and enter reveal on append, skipping initial mount and reduced motion", () => {
    const animateCalls: Array<{ key: string; keyframes: Keyframe[]; duration: number }> = [];
    const cancelSpy = vi.fn();
    const positions: Record<string, number> = { a: 0, b: 40 };

    function ListHarness() {
      const [items, setItems] = useState(["a", "b"]);
      const ref = useRef<HTMLUListElement>(null);
      useListFlip(ref, items);
      return (
        <div>
          <ul ref={ref}>
            {items.map((id) => (
              <li
                key={id}
                data-flip-key={id}
                ref={(node) => {
                  if (!node) return;
                  node.getBoundingClientRect = () =>
                    ({ top: positions[id] ?? 0, left: 0, bottom: 0, right: 0, width: 100, height: 32, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
                  node.animate = ((keyframes: Keyframe[], options?: KeyframeAnimationOptions) => {
                    animateCalls.push({
                      key: id,
                      keyframes,
                      duration: Number(options?.duration ?? 0),
                    });
                    return { cancel: cancelSpy, onfinish: null, oncancel: null } as unknown as Animation;
                  }) as HTMLElement["animate"];
                }}
              >
                {id}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              positions.a = 40;
              positions.b = 0;
              setItems(["b", "a"]);
            }}
          >
            Đổi chỗ
          </button>
          <button
            type="button"
            onClick={() => {
              positions.c = 80;
              setItems((prev) => [...prev, "c"]);
            }}
          >
            Thêm
          </button>
        </div>
      );
    }

    render(<ListHarness />);
    // Không chạy hiệu ứng lúc tải lần đầu.
    expect(animateCalls).toHaveLength(0);

    act(() => {
      screen.getByRole("button", { name: "Đổi chỗ" }).click();
    });
    expect(animateCalls.map((c) => c.key)).toEqual(["b", "a"]);
    expect(animateCalls[0]?.duration).toBe(MOTION_DURATION_SPRING_SMOOTH_MS);
    expect(animateCalls[0]?.keyframes[0]).toEqual({ transform: "translateY(40px)" });

    animateCalls.length = 0;
    act(() => {
      screen.getByRole("button", { name: "Thêm" }).click();
    });
    expect(animateCalls.map((c) => c.key)).toEqual(["c"]);
    expect(animateCalls[0]?.duration).toBe(MOTION_DURATION_SPRING_SMOOTH_MS);
    expect(animateCalls[0]?.keyframes[0]).toMatchObject({ opacity: 0 });
  });

  it("uses opacity-only fast reveal and skips FLIP translate under prefers-reduced-motion", () => {
    window.matchMedia = (query: string) =>
      ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;

    const animateCalls: Array<{ key: string; keyframes: Keyframe[]; duration: number }> = [];
    const positions: Record<string, number> = { a: 0, b: 40 };

    function ReducedHarness() {
      const [items, setItems] = useState(["a", "b"]);
      const ref = useRef<HTMLUListElement>(null);
      useListFlip(ref, items);
      return (
        <div>
          <ul ref={ref}>
            {items.map((id) => (
              <li
                key={id}
                data-flip-key={id}
                ref={(node) => {
                  if (!node) return;
                  node.getBoundingClientRect = () =>
                    ({ top: positions[id] ?? 0, left: 0, bottom: 0, right: 0, width: 100, height: 32, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
                  node.animate = ((keyframes: Keyframe[], options?: KeyframeAnimationOptions) => {
                    animateCalls.push({
                      key: id,
                      keyframes,
                      duration: Number(options?.duration ?? 0),
                    });
                    return { cancel: () => {}, onfinish: null, oncancel: null } as unknown as Animation;
                  }) as HTMLElement["animate"];
                }}
              >
                {id}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              positions.a = 40;
              positions.b = 0;
              positions.c = 80;
              setItems(["b", "a", "c"]);
            }}
          >
            Cập nhật
          </button>
        </div>
      );
    }

    render(<ReducedHarness />);
    act(() => {
      screen.getByRole("button", { name: "Cập nhật" }).click();
    });
    // Chỉ mục mới `c` hiện dần 150ms, không dịch chuyển `a`/`b`.
    expect(animateCalls).toHaveLength(1);
    expect(animateCalls[0]?.key).toBe("c");
    expect(animateCalls[0]?.duration).toBe(MOTION_DURATION_FAST_MS);
    expect(animateCalls[0]?.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });

  it("ignores page scroll offset, ignores nested data-flip-key items, and interrupts mid-flight smoothly", () => {
    const animateCalls: Array<{ key: string; keyframes: Keyframe[] }> = [];
    let pageScrollOffset = 0;
    const layoutTop: Record<string, number> = { a: 0, b: 40 };
    const activeTransformY: Record<string, number> = { a: 0, b: 0 };

    function EdgeCaseHarness() {
      const [items, setItems] = useState(["a", "b"]);
      const ref = useRef<HTMLUListElement>(null);
      useListFlip(ref, items);
      return (
        <div>
          <ul
            ref={(node) => {
              ref.current = node;
              if (!node) return;
              node.getBoundingClientRect = () =>
                ({ top: -pageScrollOffset, left: 0, bottom: 0, right: 0, width: 100, height: 120, x: 0, y: -pageScrollOffset, toJSON: () => ({}) }) as DOMRect;
            }}
          >
            {items.map((id) => (
              <li
                key={id}
                data-flip-key={id}
                ref={(node) => {
                  if (!node) return;
                  node.getBoundingClientRect = () =>
                    ({
                      top: (layoutTop[id] ?? 0) + (activeTransformY[id] ?? 0) - pageScrollOffset,
                      left: 0,
                      bottom: 0,
                      right: 0,
                      width: 100,
                      height: 32,
                      x: 0,
                      y: 0,
                      toJSON: () => ({}),
                    }) as DOMRect;
                  node.animate = ((keyframes: Keyframe[]) => {
                    animateCalls.push({ key: id, keyframes });
                    const anim = {
                      cancel: () => {
                        activeTransformY[id] = 0;
                        anim.oncancel?.();
                      },
                      onfinish: null as (() => void) | null,
                      oncancel: null as (() => void) | null,
                    };
                    return anim as unknown as Animation;
                  }) as HTMLElement["animate"];
                }}
              >
                <span>{id}</span>
                {/* Phần tử lồng nhau có data-flip-key không được danh sách cha đụng tới */}
                <div
                  data-flip-key={`nested-${id}`}
                  ref={(nested) => {
                    if (!nested) return;
                    nested.animate = ((keyframes: Keyframe[]) => {
                      animateCalls.push({ key: `nested-${id}`, keyframes });
                      return { cancel: () => {}, onfinish: null, oncancel: null } as unknown as Animation;
                    }) as HTMLElement["animate"];
                  }}
                />
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              pageScrollOffset = 300;
              layoutTop.c = 80;
              setItems((prev) => [...prev, "c"]);
            }}
          >
            Cuộn rồi thêm
          </button>
          <button
            type="button"
            onClick={() => {
              layoutTop.a = 40;
              layoutTop.b = 0;
              setItems(["b", "a", "c"]);
            }}
          >
            Đổi lần 1
          </button>
          <button
            type="button"
            onClick={() => {
              // Giả lập đang ở giữa chừng lần 1: `a` đang ở translateY(-20px) (tức vị trí nhìn thấy = 20).
              activeTransformY.a = -20;
              layoutTop.a = 0;
              layoutTop.b = 40;
              setItems(["a", "b", "c"]);
            }}
          >
            Ngắt đổi ngược
          </button>
        </div>
      );
    }

    render(<EdgeCaseHarness />);
    expect(animateCalls).toHaveLength(0);

    // Cuộn trang 300px rồi thêm `c`: chỉ `c` chạy hiệu ứng vào, `a`/`b` và phần tử lồng nhau không nhảy.
    act(() => {
      screen.getByRole("button", { name: "Cuộn rồi thêm" }).click();
    });
    expect(animateCalls.map((c) => c.key)).toEqual(["c"]);

    // Đổi chỗ lần 1 rồi ngắt giữa chừng khi `a` đang ở visual y=20 quay về layout y=0 → deltaY = +20px (không phải +60px).
    animateCalls.length = 0;
    act(() => {
      screen.getByRole("button", { name: "Đổi lần 1" }).click();
    });
    animateCalls.length = 0;
    act(() => {
      screen.getByRole("button", { name: "Ngắt đổi ngược" }).click();
    });
    const callA = animateCalls.find((c) => c.key === "a");
    expect(callA?.keyframes[0]).toEqual({ transform: "translateY(20px)" });
    expect(animateCalls.some((c) => c.key.startsWith("nested-"))).toBe(false);
  });
});
