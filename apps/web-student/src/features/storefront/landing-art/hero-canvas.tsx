"use client";

import type { PointerEvent, ReactNode } from "react";
import art from "./hero.module.css";

function tilt(event: PointerEvent<SVGSVGElement>) {
  if (event.pointerType !== "mouse" || !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
  const svg = event.currentTarget;
  const { left, top, width, height } = svg.getBoundingClientRect();
  if (!width || !height) return;
  svg.style.setProperty("--tilt-x", `${3.5 - ((event.clientY - top) / height) * 7}deg`);
  svg.style.setProperty("--tilt-y", `${((event.clientX - left) / width) * 9 - 4.5}deg`);
}

/** The print stays server-rendered; only the desktop pointer tilt needs a listener. */
export function HeroCanvas({ children }: { children: ReactNode }) {
  return (
    <svg className={art.drawing} viewBox="0 0 590 444" aria-hidden="true" focusable="false" strokeLinecap="round"
      onPointerMove={tilt} onPointerLeave={({ currentTarget }) => {
        currentTarget.style.removeProperty("--tilt-x");
        currentTarget.style.removeProperty("--tilt-y");
      }}>
      {children}
    </svg>
  );
}
