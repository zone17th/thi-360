"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A list stays fully illustrated before hydration and when IntersectionObserver is unavailable. */
export function SceneList({ ordered, className, children }: {
  ordered?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const list = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!list.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver((entries) => {
      for (const { target, intersectionRatio, isIntersecting } of entries) {
        if (intersectionRatio >= 0.28) target.setAttribute("data-in-view", "");
        else if (!isIntersecting) target.removeAttribute("data-in-view");
      }
    }, { threshold: [0, 0.28] });
    for (const item of list.current.children) observer.observe(item);
    return () => observer.disconnect();
  }, []);
  const List = ordered ? "ol" : "ul";
  return <List ref={(element) => { list.current = element; }} role="list" className={className}>{children}</List>;
}
