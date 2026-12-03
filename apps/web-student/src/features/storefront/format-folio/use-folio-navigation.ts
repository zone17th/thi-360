import { useCallback, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { createSheetMotion } from "./sheet-motion";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const controls = "button, a, input, label, select, textarea, [contenteditable=true]";

type Drag = {
  id: number;
  index: number;
  x: number;
  y: number;
  range: number;
  axis: "x" | "y" | null;
  distance: number;
};

export function useFolioNavigation(count: number) {
  const last = count - 1;
  const [active, setActive] = useState(0);
  const [announced, setAnnounced] = useState<number | null>(null);
  const current = useRef(0);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const runway = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLButtonElement[]>([]);
  const sheets = useRef<HTMLElement[]>([]);
  const drag = useRef<Drag | null>(null);
  const driver = useRef<{ select: (i: number) => void; preview: (p: number) => void } | null>(null);

  const activate = useCallback((index: number) => {
    if (index === current.current) return;
    const focus = document.activeElement;
    const ownsFocus = tabs.current.some((tab) => tab === focus) || sheets.current[current.current]?.contains(focus);
    if (ownsFocus) tabs.current[index]?.focus({ preventScroll: true });
    current.current = index;
    setActive(index);
    setAnnounced(ownsFocus ? null : index);
  }, []);

  useLayoutEffect(() => {
    const trackEl = track.current;
    const pinEl = pin.current;
    const runwayEl = runway.current;
    if (!trackEl || !pinEl || !runwayEl) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = createSheetMotion(sheets.current, current.current, preference);
    let settle: ReturnType<typeof setTimeout> | undefined;
    let anchor: { index: number; y: number; held: boolean } | null = null;
    let intent: AbortController | undefined;
    // An initial viewport restored inside the runway should open its paper.
    let lastY: number | undefined;
    let inset = 0;
    let stride = 0;
    let visible = typeof IntersectionObserver === "undefined";
    let listening = false;

    const followScroll = () => {
      const y = window.scrollY;
      if (y === lastY || !stride || drag.current) return;
      lastY = y;
      if (anchor?.held) {
        // Focusing or revealing a control may scroll the document just as much
        // as a wheel turn. Keep that sheet open until an actual scroll gesture.
        anchor.y = y;
        return;
      }
      const position = clamp(
        anchor ? anchor.index + (y - anchor.y) / stride : (inset - trackEl.getBoundingClientRect().top) / stride,
        0, last,
      );
      const index = Math.round(position);
      activate(index);
      // Dwell briefly at an integer so the full sheet is readable. Between
      // integers, the motion follows native page scroll; nothing cancels it.
      const floor = Math.floor(position);
      const fraction = clamp((position - floor - 0.1) / 0.8, 0, 1);
      motion.turn(preference.matches ? index : floor + fraction * fraction * (3 - 2 * fraction));
      clearTimeout(settle);
      if (!preference.matches && position !== index) {
        settle = setTimeout(() => motion.turn(current.current), 155);
      }
    };

    function watchForScrollIntent() {
      if (!anchor?.held || !listening) {
        intent?.abort();
        intent = undefined;
        return;
      }
      if (intent) return;
      intent = new AbortController();
      const options = { signal: intent.signal, passive: true };
      const resume = () => {
        // A passive wheel can run after the compositor moved scrollY. The
        // last held scroll is the anchor, otherwise that first delta is lost.
        if (anchor) anchor.held = false;
        intent?.abort();
        intent = undefined;
      };
      // These listeners exist only for a directly chosen, visible, pinned
      // sheet. Wheel/scrollbar use can start in the margin outside the folio.
      window.addEventListener("wheel", (e) => { if (e.deltaY && !e.ctrlKey) resume(); }, options);
      window.addEventListener("pointerdown", (e) => {
        const target = e.target;
        if (target === document.documentElement ||
            (e.pointerType === "touch" && target instanceof Element && !target.closest(controls))) resume();
      }, options);
      window.addEventListener("keydown", (e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target instanceof Element ? e.target : null;
        if (target?.closest("input, select, textarea, [contenteditable=true]")) return;
        if (e.key === " " && target?.closest("button, a")) return;
        if (["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", " "].includes(e.key)) resume();
      }, options);
    }

    function watchScroll() {
      const needed = visible && stride > 0;
      if (listening === needed) return;
      listening = needed;
      watchForScrollIntent();
      if (needed) {
        window.addEventListener("scroll", followScroll, { passive: true });
        followScroll();
      } else {
        window.removeEventListener("scroll", followScroll);
      }
    }

    const measure = () => {
      inset = parseFloat(getComputedStyle(pinEl).top) || 0;
      const h = pinEl.offsetHeight;
      const fits = h > 0 && h + Math.max(35, inset) <= window.innerHeight;
      trackEl.dataset.pinned = String(fits);
      stride = fits ? runwayEl.offsetHeight / last : 0;
      watchScroll();
    };

    function changeMotion() {
      clearTimeout(settle);
      drag.current = null;
      motion.turn(current.current);
    }

    driver.current = {
      select(index) {
        clearTimeout(settle);
        // Changing a tab must not reposition the document. The next scroll
        // starts at this choice, even when it skipped over another sheet.
        anchor = { index, y: window.scrollY, held: true };
        lastY = anchor.y;
        motion.turn(index);
        watchForScrollIntent();
      },
      preview(position) {
        clearTimeout(settle);
        if (!preference.matches) motion.turn(position, true);
      },
    };

    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    const intersection = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      if (!visible) anchor = null;
      watchScroll();
    });
    measure();
    resize?.observe(pinEl);
    intersection?.observe(trackEl);
    window.addEventListener("resize", measure);
    preference.addEventListener("change", changeMotion);
    return () => {
      intersection?.disconnect();
      resize?.disconnect();
      intent?.abort();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", followScroll);
      preference.removeEventListener("change", changeMotion);
      clearTimeout(settle);
      motion.stop();
      driver.current = null;
    };
  }, [activate, last]);

  function select(index: number) {
    drag.current = null;
    activate(index);
    driver.current?.select(index);
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target as Element;
    const tab = target.closest<HTMLButtonElement>('[role="tab"]');
    if (!tab && !target.matches('[role="tabpanel"]')) return;
    const index = tab ? tabs.current.indexOf(tab) : current.current;
    const destinations: Record<string, number> = {
      Home: 0, End: last, ArrowLeft: index - 1, ArrowUp: index - 1, ArrowRight: index + 1, ArrowDown: index + 1,
    };
    const next = destinations[event.key];
    if (next === undefined || (!tab && (next < 0 || next > last))) return;
    event.preventDefault();
    const destination = (next + count) % count;
    select(destination);
    if (tab && tabs.current[destination] !== document.activeElement) tabs.current[destination]?.focus({ preventScroll: true });
  }

  function holdQuestion(target: Element) {
    if (target.closest(controls) && sheets.current[current.current]?.contains(target)) {
      driver.current?.select(current.current);
    }
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch" && !event.isPrimary && drag.current) {
      select(drag.current.index); // A second finger belongs to a pinch, not a turn.
      return;
    }
    if (!event.isPrimary || event.button !== 0) return;
    const target = event.target as Element;
    const control = target.closest(controls);
    if (control) {
      holdQuestion(target);
      // The drawn position of a sticky button may differ from its normal
      // flow position. Clicking the ink should focus it without a UA scroll.
      if (control instanceof HTMLButtonElement && event.pointerType === "mouse") {
        event.preventDefault();
        control.focus({ preventScroll: true });
      }
      return;
    }
    if (event.pointerType !== "touch") event.preventDefault();
    drag.current = {
      id: event.pointerId, index: current.current, x: event.clientX, y: event.clientY,
      range: clamp(event.currentTarget.clientWidth * 0.22, 110, 220), axis: null, distance: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      gesture.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (gesture.axis === "y" && event.pointerType === "touch") {
        drag.current = null; // touch-action lets the browser pan or zoom normally.
        return;
      }
    }
    gesture.distance = gesture.axis === "x" ? dx : dy;
    const offset = clamp(-gesture.distance / gesture.range, -1, 1);
    driver.current?.preview(clamp(gesture.index + offset, 0, last));
  }

  function endDrag(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    if (!cancelled) pointerMove(event);
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    drag.current = null;
    if (!gesture.axis) return;
    const commit = !cancelled && Math.abs(gesture.distance) >= Math.min(46, gesture.range * 0.32);
    select(clamp(gesture.index - (commit ? Math.sign(gesture.distance) : 0), 0, last));
  }

  return {
    active, announced, track, pin, runway, tabs, sheets, select,
    handlers: {
      onKeyDown: keyDown, onPointerDown: pointerDown, onPointerMove: pointerMove,
      onFocusCapture: (event: FocusEvent<HTMLDivElement>) => holdQuestion(event.target),
      onPointerUp: (event: PointerEvent<HTMLDivElement>) => endDrag(event),
      onPointerCancel: (event: PointerEvent<HTMLDivElement>) => endDrag(event, true),
      onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => endDrag(event, true),
    },
  };
}
