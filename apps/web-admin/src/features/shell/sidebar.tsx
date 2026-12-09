"use client";

import { BrandWordmark, cn, focusRing, Tooltip } from "@thi360/ui";
import {
  Workflow,
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  ChevronsDownUp,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { getGradingItemCounts, GRADING_QUERY_KEYS } from "@/features/grading/api";
import { filterNavigation, isActivePath, NAVIGATION, type NavGroup } from "@/lib/navigation";
import { usePermissions } from "@/features/session/session-provider";
import { RailGroup, type RailSelection } from "./rail-group";
import { useNavPreference } from "./nav-preferences";
import styles from "./shell.module.css";

const groupIcons: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  operations: Workflow,
  users: Users,
  content: BookOpen,
  commerce: ShoppingBag,
  learners: GraduationCap,
  system: Settings2,
};

export function BrandMark({ className }: { className?: string }) {
  const t = useTranslations("shell");
  return (
    <div className={className}>
      <BrandWordmark alt="" />
      <span className="sr-only">{t("brand")}</span>
    </div>
  );
}

/** A single icon beside the width control operates only on groups the user can see. */
export function GroupToggle() {
  const t = useTranslations("shell");
  const { permissions, entries } = usePermissions();
  const [saved, setSaved] = useNavPreference("openGroups", "");
  const groups = filterNavigation(NAVIGATION, permissions, undefined, entries).filter((group) => group.items.length > 1);
  if (!groups.length) return null;
  const opened = new Set(saved.split(","));
  const allOpen = groups.every((group) => opened.has(group.id));
  const label = t(allOpen ? "collapseGroups" : "expandGroups");
  const Icon = allOpen ? ChevronsDownUp : ChevronsUpDown;
  return (
    <Tooltip content={label} side="top">
      <button
        type="button"
        aria-label={label}
        onClick={() => setSaved(allOpen ? "" : groups.map((group) => group.id).join(","))}
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-sm text-text-secondary hover:bg-subtle",
          focusRing,
        )}
      >
        <Icon aria-hidden className="size-4" />
      </button>
    </Tooltip>
  );
}

function browseRows(e: KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  const popup = (e.target as HTMLElement).closest("[data-flyout]");
  const rows = Array.from((popup ?? e.currentTarget).querySelectorAll<HTMLElement>("[data-nav-row]")).filter(
    (el) => !el.closest("[inert]") && Boolean(el.closest("[data-flyout]")) === Boolean(popup),
  );
  const i = rows.indexOf(e.target as HTMLElement);
  if (i < 0) return;
  e.preventDefault();
  rows[
    e.key === "Home"
      ? 0
      : e.key === "End"
      ? rows.length - 1
      : (rows.length + i + (e.key === "ArrowDown" ? 1 : -1)) % rows.length
  ]?.focus();
}

function GroupLinks({
  group,
  label,
  pathname,
  count,
  onNavigate,
}: {
  group: NavGroup;
  label: string;
  pathname: string;
  count: number;
  onNavigate: () => void;
}) {
  const t = useTranslations();
  const listRef = useRef<HTMLUListElement>(null);
  const indicatorRef = useRef<HTMLLIElement>(null);
  const hadActiveRef = useRef(false);
  const prevActiveIdRef = useRef<string | null>(null);
  const lastSizeRef = useRef<{ width: number; height: number } | null>(null);

  const activeId = group.items.find((item) => isActivePath(item, pathname))?.id ?? null;

  const place = useCallback((animate: boolean) => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator) return false;

    const activeLink = list.querySelector<HTMLElement>('[aria-current="page"]');
    if (!activeLink || activeLink.offsetHeight === 0) {
      indicator.style.opacity = "0";
      delete list.dataset.measured;
      return false;
    }

    const top = activeLink.offsetTop + 8;
    const left = activeLink.offsetLeft;
    const height = Math.max(0, activeLink.offsetHeight - 16);

    indicator.dataset.ready = animate ? "true" : "false";
    indicator.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    indicator.style.height = `${height}px`;
    indicator.style.opacity = "1";
    list.dataset.measured = "true";
    lastSizeRef.current = { width: list.offsetWidth, height: list.offsetHeight };
    return true;
  }, []);

  useLayoutEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator) return;

    if (!activeId) {
      hadActiveRef.current = false;
      prevActiveIdRef.current = null;
      indicator.dataset.ready = "false";
      indicator.style.opacity = "0";
      delete list.dataset.measured;
      return;
    }

    const shouldAnimate = hadActiveRef.current && prevActiveIdRef.current !== activeId;
    if (place(shouldAnimate)) {
      hadActiveRef.current = true;
    }
    prevActiveIdRef.current = activeId;
  }, [activeId, place]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const prev = lastSizeRef.current;
      const width = list.offsetWidth;
      const height = list.offsetHeight;
      if (prev && prev.width === width && prev.height === height) return;
      if (place(false)) {
        hadActiveRef.current = true;
      }
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [place]);

  return (
    <ul ref={listRef} className={styles.tree} aria-label={label}>
      <li
        ref={indicatorRef}
        aria-hidden="true"
        role="presentation"
        data-active-indicator=""
        data-ready="false"
        className={styles.activeIndicator}
      />
      {group.items.map((item) => {
        const active = item.id === activeId;
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              data-nav-row
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-8 items-center gap-2 rounded-sm px-2 py-1 text-field-label text-text-secondary transition-colors duration-(--duration-fast) ease-(--ease-out) hover:bg-subtle",
                focusRing,
                active &&
                  "bg-primary-50 font-semibold text-primary-text before:absolute before:inset-y-2 before:left-0 before:border-l-2 before:border-primary-text",
              )}
              onClick={onNavigate}
            >
              <item.icon aria-hidden className="size-4 shrink-0" />
              {t(`nav.items.${item.id}.label`)}
              {item.id === "grading" && count > 0 && (
                <span className={styles.badge} aria-label={t("shell.waitingGrading", { count })}>
                  {count}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NavigationGroups({
  onNavigate,
  compact = false,
  drawer = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
  drawer?: boolean;
}) {
  const t = useTranslations(),
    pathname = usePathname();
  const { isLoading, permissions, entries } = usePermissions();
  const groups = filterNavigation(NAVIGATION, permissions, undefined, entries);
  const [saved, setSaved] = useNavPreference("openGroups", "");
  const expanded = new Set(saved.split(",").filter(Boolean));
  const [flyout, setFlyout] = useState<RailSelection>(null);
  const routeKey = `${pathname}|${String(compact)}`;
  const [prevRouteKey, setPrevRouteKey] = useState(routeKey);
  if (routeKey !== prevRouteKey) {
    setPrevRouteKey(routeKey);
    if (flyout !== null) setFlyout(null);
  }
  const canGrade = permissions.has("GRADING.VIEW");
  const { data: counts } = useQuery({
    queryKey: GRADING_QUERY_KEYS.counts({}),
    queryFn: ({ signal }) => getGradingItemCounts({}, signal),
    enabled: canGrade,
  });
  const count = canGrade ? counts?.waiting ?? 0 : 0;
  if (isLoading)
    return (
      <p role="status" className="p-2 text-caption text-text-muted">
        {t("shell.menuLoading")}
      </p>
    );
  return (
    <div className={cn(styles.groups, compact && styles.compact)} onKeyDown={browseRows}>
      {groups.map((group) => {
        const label = t(`nav.groups.${group.id}`),
          active = group.items.some((item) => isActivePath(item, pathname));
        const one = group.items.length === 1 ? group.items[0] : undefined;
        const Icon = one?.icon ?? groupIcons[group.id] ?? LayoutDashboard;
        const hasCount = group.items.some((item) => item.id === "grading") && count > 0;
        const badge = hasCount ? (
          <span className={styles.badge} title={t("shell.waitingGrading", { count })}>
            {count}
          </span>
        ) : null;
        if (one) {
          const name = t(`nav.items.${one.id}.label`);
          const link = (
            <Link
              href={one.href}
              data-nav-row
              aria-label={name}
              aria-description={hasCount ? t("shell.waitingGrading", { count }) : undefined}
              aria-current={active ? "page" : undefined}
              data-active={active}
              onClick={onNavigate}
              className={cn(styles.row, focusRing)}
            >
              <Icon aria-hidden className="size-[18px]" />
              <span className={styles.rowLabel}>{name}</span>
              {badge}
            </Link>
          );
          return (
            <div key={group.id} className={styles.group}>
              {compact ? (
                <Tooltip content={name} side="right">
                  {link}
                </Tooltip>
              ) : (
                link
              )}
            </div>
          );
        }
        return (
          <RailGroup
            key={group.id}
            id={group.id}
            label={label}
            active={active}
            icon={Icon}
            compact={compact}
            inlineOpen={!compact && expanded.has(group.id)}
            preview={!drawer}
            badge={badge}
            badgeDescription={hasCount ? t("shell.waitingGrading", { count }) : undefined}
            toggleInline={(next) => {
              if (next) expanded.add(group.id);
              else expanded.delete(group.id);
              setSaved(Array.from(expanded).join(","));
            }}
            selection={flyout}
            onChange={setFlyout}
          >
            <GroupLinks
              group={group}
              label={label}
              pathname={pathname}
              count={count}
              onNavigate={() => {
                setFlyout(null);
                onNavigate?.();
              }}
            />
          </RailGroup>
        );
      })}
    </div>
  );
}

export function Sidebar({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const t = useTranslations("shell");
  const label = t(expanded ? "collapseMenu" : "expandMenu");
  return (
    <nav aria-label={t("menuLabel")} className={styles.nav}>
      <NavigationGroups compact={!expanded} />
      <div className={styles.footer}>
        <Tooltip content={label} side="right">
          <button
            type="button"
            aria-expanded={expanded}
            aria-keyshortcuts="["
            aria-label={label}
            onClick={onToggle}
            className={cn(
              "flex min-h-10 items-center gap-2 rounded-sm px-2 text-field-label font-medium text-text-secondary hover:bg-subtle",
              !expanded && "justify-center",
              focusRing,
            )}
          >
            {expanded ? (
              <PanelLeftClose aria-hidden className="size-[18px]" />
            ) : (
              <PanelLeftOpen aria-hidden className="size-[18px]" />
            )}
            {expanded && <span>{t("collapseLabel")}</span>}
          </button>
        </Tooltip>
        {expanded && <GroupToggle />}
      </div>
    </nav>
  );
}
