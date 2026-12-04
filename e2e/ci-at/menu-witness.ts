type MenuKey = "ArrowDown" | "Escape";
type Place = "trigger" | "menu" | "other" | number;
type Point = "pre-key" | "key-return" | "pre-copy" | "post-copy" | "assertion-end";
type Delivery = { target: Place; trusted: boolean; repeat: boolean; modified: boolean; prevented: boolean };

// Serialized by Playwright: keep this closure isolated from the application's event handling.
export function observeMenu({ button, popup, url, target }: { button: Element; popup: Element; url: string; target?:Element }) {
  if (!(popup instanceof HTMLElement) || !(button instanceof HTMLButtonElement)) throw Error("Menu nodes unavailable");
  const trigger = button, menu = popup, triggerId = trigger.id, menuId = menu.id;
  if (!triggerId || !menuId || location.href !== url || !document.hasFocus() ||
      trigger.getAttribute("aria-controls") !== menuId || menu.getAttribute("role") !== "menu") throw Error("Menu identity unavailable");
  const lifetime = new AbortController();
  let phase: AbortController | undefined, invalid = false;
  const health = () => {
    const same = !invalid && location.href === url && document.hasFocus() && document.visibilityState === "visible" &&
      trigger.isConnected && document.getElementById(triggerId) === trigger && document.querySelectorAll("#" + CSS.escape(triggerId)).length === 1;
    const linked = menu.getAttribute("role") === "menu" && menu.isConnected && document.getElementById(menuId) === menu && document.querySelectorAll("#" + CSS.escape(menuId)).length === 1 && trigger.getAttribute("aria-controls") === menuId;
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"]):not([disabled]):not([data-disabled])')).filter(i => i.closest('[role="menu"]') === menu);
    const rect = menu.getBoundingClientRect(), style = getComputedStyle(menu);
    return { same, linked, items, visible: linked && rect.width > 0 && rect.height > 0 && style.visibility === "visible",
      expanded: trigger.getAttribute("aria-expanded") === "true" };
  };
  function place(el: EventTarget | null): Place {
    if (el === trigger) return "trigger";
    if (el === menu) return "menu";
    const i = health().items.indexOf(el as Element);
    return i >= 0 && !(target && i===0 && el!==target) ? i : "other";
  }
  function state() {
    const { same, linked, visible, expanded, items } = health();
    return { same, linked, visible, expanded, itemCount: Math.min(items.length, 32), itemOverflow: items.length > 32, focus: place(document.activeElement) };
  }
  const blank = () => ({
    window: null as Delivery | null, menu: null as Delivery | null, bubble: null as Delivery | null,
    windowCount: 0, duplicate: false, transitions: [] as Place[], focusOverflow: false,
    samples: [] as { at: Point; focus: Place }[], sampleOverflow: false,
  });
  let trace = blank();
  function stop() { phase?.abort(); phase = undefined; }
  function invalidate() { invalid = true; stop(); lifetime.abort(); }
  let escaping=false;
  document.addEventListener("focusout",e=>{
    if(target && e.target===target && !escaping)invalidate();
  },{capture:true,passive:true,signal:lifetime.signal});
  window.addEventListener("pagehide", invalidate, { signal: lifetime.signal });
  window.addEventListener("blur", invalidate, { signal: lifetime.signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) invalidate(); }, { signal: lifetime.signal });
  function point(at: Point) {
    if (trace.samples.length < 24) trace.samples.push({ at, focus: place(document.activeElement) });
    else trace.sampleOverflow = true;
    return state();
  }
  return {
    state,
    bound(focused:boolean) {
      const h=health();
      return h.same && h.linked && h.visible && h.expanded && h.items.length===3 && h.items[0]===target &&
        target instanceof HTMLAnchorElement && target.href===new URL("/#support",url).href &&
        target.checkVisibility({visibilityProperty:true,opacityProperty:true}) && target.getBoundingClientRect().width>0 && target.getBoundingClientRect().height>0 &&
        (!focused || document.activeElement===target);
    },
    arm(key: MenuKey) {
      stop(); trace = blank(); if (invalid) throw Error("Observation invalidated");
      phase = new AbortController();
      const listen = (where: "window" | "menu" | "bubble") => (e: KeyboardEvent) => {
        if (e.key !== key) return;
        if (where === "window") {
          if(key==="Escape" && target && e.target===target && e.isTrusted && !e.repeat &&
             !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey)escaping=true;
          trace.duplicate ||= trace.windowCount > 0;
          trace.windowCount = Math.min(2, trace.windowCount + 1);
        }
        trace[where] ??= { target: place(e.target), trusted: e.isTrusted, repeat: e.repeat,
          modified: e.altKey || e.ctrlKey || e.metaKey || e.shiftKey, prevented: e.defaultPrevented };
      };
      const capture = { capture: true, passive: true, signal: phase.signal };
      window.addEventListener("keydown", listen("window"), capture);
      menu.addEventListener("keydown", listen("menu"), capture);
      document.addEventListener("keydown", listen("bubble"), { ...capture, capture: false });
      document.addEventListener("focusin", e => {
        if (trace.transitions.length < 8) trace.transitions.push(place(e.target));
        else trace.focusOverflow = true;
      }, capture);
      return point("pre-key");
    },
    point,
    end() { stop(); const end = point("assertion-end"); return { ...trace, uninterrupted: !invalid, end }; },
    close() { stop(); lifetime.abort(); },
  };
}
