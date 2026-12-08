"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { useContentReference } from "@/features/content/queries";
import { usePartNames } from "./components/create-exam-fields";
import type { ExamTemplate } from "./types";

export function useTemplateLabel(): (template: ExamTemplate) => string {
  const t = useTranslations("exams.templateName");
  const tKind = useTranslations("exams.kind");
  const subjects = useContentReference().data?.subjects;
  const { partNameFor } = usePartNames();
  return useCallback(
    (template) => {
      const kind = tKind.has(template.kind) ? tKind(template.kind) : template.kind;
      const subject = subjects?.find((item) => item.code === template.subjectCode)?.name ?? template.subjectCode ?? "";
      const part = template.partCode ? partNameFor(template.kind, [template])(template.partCode) : "";
      const base =
        template.scope === "PART"
          ? t("part", { kind, scope: part })
          : template.scope === "SUBJECT"
            ? t("subject", { kind, subject })
            : t("full", { kind });
      return template.structureYear == null ? base : t("withYear", { name: base, year: String(template.structureYear) });
    },
    [t, tKind, subjects, partNameFor],
  );
}
