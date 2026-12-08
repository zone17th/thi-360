"use client";

import { FormField, Input } from "@thi360/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { RawInputStore } from "./raw-input-store";

export const TARGET_FIELD = "TARGET";

const POSITIVE_INTEGER = /^\d+$/;

function parsePositiveInteger(text: string): number | null {
  const trimmed = text.trim();
  if (!POSITIVE_INTEGER.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

interface SubjectTargetFieldProps {
  sectionId: string;
  value: number | null;
  rawInputs?: RawInputStore;
  onChange: (target: number) => void;
}

export function SubjectTargetField({ sectionId, value, rawInputs, onChange }: SubjectTargetFieldProps) {
  const t = useTranslations("exams.tsa.rows");
  const [text, setText] = useState(() => rawInputs?.get(sectionId, null, TARGET_FIELD)?.text ?? (value === null ? "" : String(value)));
  const [lastValue, setLastValue] = useState(value);

  if (value !== lastValue) {
    setLastValue(value);
    const parsed = parsePositiveInteger(text);
    if (parsed !== value) setText(value === null ? "" : String(value));
  }

  const parsed = parsePositiveInteger(text);
  const error = parsed === null ? t("targetMin") : undefined;

  return (
    <FormField label={t("targetLabel")} error={error} className="max-w-60">
      {(controlProps) => (
        <Input
          {...controlProps}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          data-form-field={TARGET_FIELD}
          data-testid="subject-target-input"
          value={text}
          className="h-9 w-24 text-right tabular-nums"
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            const nextValue = parsePositiveInteger(next);
            if (nextValue === null) {
              rawInputs?.set({ sectionId, blockId: null, field: TARGET_FIELD, text: next, code: "targetInvalid" });
              return;
            }
            rawInputs?.clear(sectionId, null, TARGET_FIELD);
            if (nextValue !== value) {
              setLastValue(nextValue);
              onChange(nextValue);
            }
          }}
        />
      )}
    </FormField>
  );
}
