"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  COLUMN_PITCH,
  HEADER_HEIGHT,
  NODE_HEIGHT,
  NODE_WIDTH,
  type Slot,
} from "./structure-layout";

type Point = { x: number; y: number };
type Camera = Point & { k: number };
const clampZoom = (k: number) => Math.max(0.01, Math.min(2.5, k));
export function useStructureCamera(columns: number, height: number) {
  // The Radix portal mounts after this hook. Bind measurements and listeners
  // to the mounted element even if a leaf never receives new children.
  const element = useRef<HTMLDivElement | null>(null);
  const [pitch, setPitch] = useState(COLUMN_PITCH);
  const [mounted, setMounted] = useState(false);
  const viewport = useCallback((node: HTMLDivElement | null) => {
    element.current = node;
    setMounted(node !== null);
  }, []);
  const percent = useRef<HTMLOutputElement>(null),
    auto = useRef<HTMLInputElement>(null);
  const camera = useRef<Camera>({ x: 20, y: 60, k: 1 }),
    animation = useRef(0);
  const stop = useCallback(() => cancelAnimationFrame(animation.current), []);
  const paint = useCallback((c: Camera) => {
    camera.current = c;
    const el = element.current;
    if (!el) return;
    el.style.setProperty("--cam-x", c.x + "px");
    el.style.setProperty("--cam-y", c.y + "px");
    el.style.setProperty("--cam-k", String(c.k));
    el.style.setProperty(
      "--grid",
      22 * c.k * (c.k < 0.48 ? 3 : c.k < 0.78 ? 2 : 1) + "px",
    );
    if (percent.current) percent.current.value = Math.round(c.k * 100) + "%";
  }, []);
  const move = useCallback(
    (to: Camera, animate = false) => {
      stop();
      const from = camera.current;
      if (
        !animate ||
        (from.k === to.k && from.x === to.x && from.y === to.y) ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        paint(to);
        return;
      }
      const t0 = performance.now();
      const tick = (t: number) => {
        const f = Math.max(0, Math.min(1, (t - t0) / 180)),
          w = 1 - (1 - f) ** 3;
        paint({
          x: from.x + (to.x - from.x) * w,
          y: from.y + (to.y - from.y) * w,
          k: from.k + (to.k - from.k) * w,
        });
        if (f < 1) animation.current = requestAnimationFrame(tick);
      };
      animation.current = requestAnimationFrame(tick);
    },
    [paint, stop],
  );
  const fit = useCallback(
    (force: boolean, animate = true) => {
      const el = element.current;
      if (!el?.clientWidth || (!force && !auto.current?.checked)) return;
      const w = el.clientWidth,
        h = el.clientHeight,
        count = Math.max(1, columns);
      const pad = w < 740 ? 10 : 20;
      const k = clampZoom(
        Math.min(
          1,
          w / (count * COLUMN_PITCH),
          (h - HEADER_HEIGHT - 2 * pad) / height,
        ),
      );
      // All configured lanes keep the same screen width, even when one tall
      // stack limits the zoom. Manual pan/zoom retains this world spacing.
      const lane = w / count;
      setPitch(lane / k);
      if (force && auto.current) auto.current.checked = true;
      move(
        { k, x: (lane - NODE_WIDTH * k) / 2, y: (h + HEADER_HEIGHT) / 2 },
        animate,
      );
    },
    [columns, height, move],
  );
  useLayoutEffect(() => {
    if (!mounted) return;
    fit(false, false);
    const el = element.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => fit(false, false));
    observer.observe(el);
    return () => observer.disconnect();
  }, [mounted, fit]);
  const manual = useCallback(() => {
    stop();
    if (auto.current) auto.current.checked = false;
  }, [stop]);
  const zoom = useCallback(
    (factor: number, point?: Point) => {
      const el = element.current;
      if (!el) return;
      manual();
      const p = point ?? {
          x: el.clientWidth / 2,
          y: (el.clientHeight + HEADER_HEIGHT) / 2,
        },
        c = camera.current,
        k = clampZoom(c.k * factor),
        r = k / c.k;
      paint({ k, x: p.x - (p.x - c.x) * r, y: p.y - (p.y - c.y) * r });
    },
    [manual, paint],
  );
  const reveal = useCallback(
    (p: Slot) => {
      const el = element.current;
      if (!el?.clientWidth) return;
      const c = camera.current;
      const x = c.x + c.k * p.x,
        y = c.y + c.k * p.y;
      if (
        x >= 0 &&
        x + NODE_WIDTH * c.k <= el.clientWidth &&
        y >= HEADER_HEIGHT &&
        y + NODE_HEIGHT * c.k <= el.clientHeight
      )
        return;
      manual();
      paint({
        k: c.k,
        x: (el.clientWidth - NODE_WIDTH * c.k) / 2 - c.k * p.x,
        y:
          (el.clientHeight + HEADER_HEIGHT - NODE_HEIGHT * c.k) / 2 - c.k * p.y,
      });
    },
    [manual, paint],
  );
  useEffect(() => {
    if (!mounted) return;
    const el = element.current;
    if (!el) return;
    const points = new Map<number, Point>();
    let drag: { id: number; p: Point; cam: Camera; moved: boolean } | undefined;
    let pinch: { mid: Point; dist: number; cam: Camera } | undefined;
    let suppress = false;
    function point(e: MouseEvent): Point {
      const rect = el!.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    function pair() {
      const [a, b] = [...points.values()] as [Point, Point];
      return {
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      };
    }
    function down(e: PointerEvent) {
      if (e.button !== 0 && e.button !== 1) return;
      const p = point(e);
      points.set(e.pointerId, p);
      suppress = false;
      stop();
      if (!(e.target as Element).closest("button") || e.button === 1) {
        el!.setPointerCapture(e.pointerId);
        el!.focus({ preventScroll: true });
      }
      if (points.size === 1)
        drag = { id: e.pointerId, p, cam: { ...camera.current }, moved: false };
      else if (points.size === 2) {
        manual();
        pinch = { ...pair(), cam: { ...camera.current } };
        drag = undefined;
        suppress = true;
        for (const id of points.keys()) el!.setPointerCapture(id);
      }
    }
    function motion(e: PointerEvent) {
      if (!points.has(e.pointerId)) return;
      const p = point(e);
      points.set(e.pointerId, p);
      if (pinch && points.size === 2) {
        const cur = pair(),
          c = pinch.cam,
          k = clampZoom((c.k * cur.dist) / pinch.dist),
          r = k / c.k;
        paint({
          k,
          x: cur.mid.x - (pinch.mid.x - c.x) * r,
          y: cur.mid.y - (pinch.mid.y - c.y) * r,
        });
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const dx = p.x - drag.p.x,
        dy = p.y - drag.p.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) {
        manual();
        el!.setPointerCapture(e.pointerId);
        drag.moved = true;
        suppress = true;
        el!.dataset.dragging = "true";
      }
      paint({ k: drag.cam.k, x: drag.cam.x + dx, y: drag.cam.y + dy });
    }
    function release(e: PointerEvent) {
      if (!points.delete(e.pointerId)) return;
      if (points.size === 1) {
        const [id, p] = [...points][0]!;
        drag = { id, p, cam: { ...camera.current }, moved: true };
        suppress = true;
      } else if (!points.size) {
        drag = undefined;
        delete el!.dataset.dragging;
      }
      pinch = undefined;
    }
    function click(e: MouseEvent) {
      if (suppress && e.detail) {
        e.preventDefault();
        e.stopPropagation();
        suppress = false;
      }
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const unit =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el!.clientHeight : 1;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        manual();
        const c = camera.current;
        paint({
          ...c,
          x: c.x - unit * (e.deltaX || e.deltaY),
          y: e.shiftKey ? c.y : c.y - unit * e.deltaY,
        });
      } else
        zoom(
          Math.exp(-Math.max(-230, Math.min(230, e.deltaY * unit)) * 0.0025),
          point(e),
        );
    }
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "+" || e.key === "=") zoom(1.25);
      else if (e.key === "-") zoom(0.8);
      else if (e.key === "0") fit(true);
      else if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        manual();
        const c = camera.current,
          n = e.shiftKey ? 110 : 36;
        paint({
          ...c,
          x:
            c.x + (e.key === "ArrowLeft" ? n : e.key === "ArrowRight" ? -n : 0),
          y: c.y + (e.key === "ArrowUp" ? n : e.key === "ArrowDown" ? -n : 0),
        });
      } else return;
      e.preventDefault();
    }
    function focus(e: FocusEvent) {
      const target = e.target as HTMLElement;
      if (!target.matches("button:focus-visible")) return;
      const node = target.closest<HTMLElement>("[data-world-x]");
      if (node)
        reveal({
          x: Number(node.dataset.worldX),
          y: Number(node.dataset.worldY),
        });
    }
    const controller = new AbortController(),
      signal = controller.signal;
    el.addEventListener("pointerdown", down, { signal });
    el.addEventListener("pointermove", motion, { signal });
    window.addEventListener("pointerup", release, { signal, capture: true });
    window.addEventListener("pointercancel", release, {
      signal,
      capture: true,
    });
    el.addEventListener("click", click, { signal, capture: true });
    el.addEventListener("wheel", wheel, { signal, passive: false });
    el.addEventListener("keydown", key, { signal });
    el.addEventListener("focusin", focus, { signal });
    return () => {
      controller.abort();
      stop();
    };
  }, [mounted, zoom, fit, paint, manual, stop, reveal]);
  return { pitch, viewport, percent, auto, zoom, fit, reveal, stop };
}
