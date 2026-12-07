"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { composeLink } from "./context";
export function SupportEntry({ kind, id, from }: { kind: "ORDER" | "ATTEMPT" | "RESULT"; id: string; from: string }) {
  const t = useTranslations("supportFlow");
  return <Link prefetch={false} className="inline-flex min-h-11 items-center text-label font-semibold text-primary-text underline" href={composeLink(kind, id, from)}>
    {id ? t(({ ORDER: "orderHelp", ATTEMPT: "attemptHelp", RESULT: "resultHelp" } as const)[kind]) : t("newTitle")}
  </Link>;
}
