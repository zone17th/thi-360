"use client";

import { BrandLogo, BrandWordmark, cn, focusRing, IconButton } from "@thi360/ui";
import {
  BookOpen,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  GraduationCap,
  LayoutDashboard,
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
import { useId, useState } from "react";
import { filterNavigation, isActivePath, NAVIGATION, type NavGroup } from "@/lib/navigation";
import { usePermissions } from "@/features/session/session-provider";
import { RailGroup, type RailSelection } from "./rail-group";

const groupIcons: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  users: Users,
  content: BookOpen,
  commerce: ShoppingBag,
  learners: GraduationCap,
  system: Settings2,
};

export function BrandMark({ className }: { className?: string }) {
  const t = useTranslations("shell");
  return (
    <div className={cn("flex items-center gap-2 px-2", className)}>
      <BrandWordmark alt="" className="h-9" />
      <span className="sr-only">{t("brand")}</span>
    </div>
  );
}

function GroupLinks({
  group,
  label,
  pathname,
  onNavigate,
}: {
  group: NavGroup;
  label: string;
  pathname: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("nav.items");
  return (
    <ul aria-label={label} className="grid gap-0.5 py-1">
      {group.items.map((item) => {
        const active = isActivePath(item, pathname),
          Icon = item.icon;
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "relative flex min-h-10 items-center gap-2.5 rounded-sm px-3 py-1 text-label pointer-coarse:min-h-11",
                focusRing,
                active
                  ? "bg-primary-50 font-semibold text-primary-text before:absolute before:inset-y-2 before:left-0 before:border-l-2 before:border-primary-text"
                  : "font-medium text-text-secondary hover:bg-subtle",
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {t(`${item.id}.label`)}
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
  initiallyFolded = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
  initiallyFolded?: boolean;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const { isLoading, permissions } = usePermissions();
  const groups = filterNavigation(NAVIGATION, permissions);
  const prefix = useId();
  const [closed, setClosed] = useState(() => new Set(initiallyFolded ? NAVIGATION.map((g) => g.id) : []));
  const [flyout, setFlyout] = useState<RailSelection>(null);
  const allOpen = groups.every((g) => !closed.has(g.id));

  if (isLoading)
    return (
      <p role="status" className="px-1 py-2 text-caption text-text-muted">
        {t("shell.menuLoading")}
      </p>
    );
  return (
    <>
      {!compact && (
        <button
          type="button"
          onClick={() => setClosed(new Set(allOpen ? groups.map((g) => g.id) : []))}
          className={cn(
            "mb-2 flex min-h-9 items-center justify-between gap-2 rounded-sm px-3 text-caption font-medium text-text-muted hover:bg-subtle hover:text-text pointer-coarse:min-h-11",
            focusRing,
          )}
        >
          {t(allOpen ? "shell.collapseGroups" : "shell.expandGroups")}
          {allOpen ? (
            <ChevronsDownUp aria-hidden className="size-4" />
          ) : (
            <ChevronsUpDown aria-hidden className="size-4" />
          )}
        </button>
      )}
      {groups.map((group) => {
        const label = t(`nav.groups.${group.id}`);
        const open = !closed.has(group.id);
        const Icon = groupIcons[group.id] ?? group.items[0]!.icon;
        const active = group.items.some((i) => isActivePath(i, pathname));
        const listId = prefix + group.id;
        if (compact)
          return (
            <RailGroup
              key={group.id}
              id={group.id}
              label={label}
              icon={Icon}
              active={active}
              selection={flyout}
              onChange={setFlyout}
            >
              <GroupLinks
                group={group}
                label={label}
                pathname={pathname}
                onNavigate={() => setFlyout(null)}
              />
            </RailGroup>
          );
        return (
          <div key={group.id} className="border-t border-border py-1">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() =>
                setClosed((previous) => {
                  const next = new Set(previous);
                  if (next.has(group.id)) next.delete(group.id);
                  else next.add(group.id);
                  return next;
                })
              }
              className={cn(
                "flex min-h-9 w-full items-center gap-2 rounded-sm px-2 text-field-label font-semibold text-text-muted hover:bg-subtle pointer-coarse:min-h-11",
                focusRing,
                active && !open && "text-primary-text",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {label}
              <ChevronDown aria-hidden className={cn("ml-auto size-4", !open && "-rotate-90")} />
            </button>
            <div id={listId} hidden={!open} className="pl-2">
              <GroupLinks group={group} label={label} pathname={pathname} onNavigate={onNavigate} />
            </div>
          </div>
        );
      })}
    </>
  );
}

export function Sidebar() {
  const t = useTranslations("shell");
  const [mode, setMode] = useState<"initial" | "rail" | "folded">("initial");
  const compact = mode === "rail";
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("menuLabel")}
      className={cn(
        "sticky top-0 z-20 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-border bg-surface lg:flex",
        compact ? "w-16 items-center gap-1.5 px-1.5" : "w-62 px-3",
      )}
    >
      <div
        className={cn(
          "sticky top-0 z-10 mb-2 flex shrink-0 items-center border-b border-border bg-surface py-3",
          compact ? "w-full flex-col gap-2" : "justify-between",
        )}
      >
        {compact ? <BrandLogo label={t("brand")} /> : <BrandMark />}
        <IconButton
          icon={compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          aria-label={t(compact ? "expandMenu" : "collapseMenu")}
          onClick={() => setMode(compact ? "folded" : "rail")}
        />
      </div>
      <NavigationGroups
        key={compact ? pathname + mode : mode}
        compact={compact}
        initiallyFolded={mode === "folded"}
      />
    </nav>
  );
}
