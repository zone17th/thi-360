"use client";

import { cn, focusRing } from "@thi360/ui";
import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type RailSelection = { id: string; pinned: boolean } | null;

/** Keep the links next to their trigger in tab order, even when shown above the scrolling rail. */
export function RailGroup({
  id,
  label,
  icon: Icon,
  active,
  selection,
  onChange,
  children,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  selection: RailSelection;
  onChange: (next: RailSelection) => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const panelId = useId();
  const anchor = "--nav-" + panelId.replace(/[^\w-]/g, "");
  const open = selection?.id === id;

  useLayoutEffect(() => {
    const content = panel.current,
      trigger = button.current;
    if (!open || !content || !trigger) return;
    if (typeof content.showPopover === "function") {
      content.setAttribute("popover", "manual");
      content.showPopover();
    }
    const anchored = window.CSS?.supports("position-area: right span-bottom");
    const place = () => {
      if (!anchored) {
        const rect = trigger.getBoundingClientRect();
        content.style.left = rect.right + "px";
        content.style.top = Math.max(4, Math.min(rect.top, innerHeight - content.offsetHeight - 4)) + "px";
      }
    };
    place();
    const resize = () => {
      if (!trigger.getClientRects().length) onChange(null);
      else place();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (content.contains(document.activeElement)) trigger.focus();
      onChange(null);
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) onChange(null);
    };
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", place, true);
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    return () => {
      clearTimeout(closeTimer.current);
      content.hidePopover?.();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, onChange]);

  return (
    <div
      ref={root}
      onPointerEnter={(e) => {
        clearTimeout(closeTimer.current);
        if (e.pointerType !== "touch" && !open) onChange({ id, pinned: false });
      }}
      onPointerLeave={() => {
        if (!open || selection.pinned) return;
        // Allow a diagonal path from the group icon to the first link.
        closeTimer.current = setTimeout(() => {
          if (!panel.current?.contains(document.activeElement)) onChange(null);
        }, 160);
      }}
      onBlur={(e) => {
        if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) onChange(null);
      }}
    >
      <button
        type="button"
        ref={button}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        style={{ anchorName: anchor } as CSSProperties}
        onClick={() => {
          clearTimeout(closeTimer.current);
          onChange(open && selection.pinned ? null : { id, pinned: true });
        }}
        className={cn(
          "relative grid size-11 place-items-center rounded-md text-text-secondary hover:bg-subtle",
          focusRing,
          active && "border border-primary-600 bg-primary-50 text-primary-text",
          open && "bg-subtle text-text",
        )}
      >
        <Icon className="size-5" aria-hidden />
      </button>
      {open && (
        <div
          id={panelId}
          ref={panel}
          style={{ positionAnchor: anchor } as CSSProperties}
          className="fixed inset-auto z-50 m-0 hidden w-60 overflow-visible border-0 bg-transparent p-0 pl-2 text-text lg:block supports-[position-area:right_span-bottom]:[position-area:right_span-bottom] supports-[position-area:right_span-bottom]:[position-try-fallbacks:flip-block]"
        >
          <div className="max-h-[calc(100dvh-1rem)] overflow-auto rounded-lg border border-border bg-surface p-2 shadow-md">
            <p className="border-b border-border px-3 pt-1 pb-2 text-field-label font-semibold">{label}</p>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
