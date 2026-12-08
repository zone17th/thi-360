"use client";

import { Chip, cn, focusRing, Switch } from "@thi360/ui";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { canRequire } from "../allocation";
import { richNodes } from "../components/exam-review-shared";
import type { QuotaBasis, QuotaEnforcement } from "../types";
import { LockReason, type LockReasonCode } from "./lock-reason";

interface SubjectEnforcementProps {
  mode?: "SWITCH";
  /** Tên bảng đứng trong nhãn nhóm, để đọc màn hình phân biệt các phân bố cùng trang. */
  name: string;
  /** Mức đang lưu của phân bố. */
  value: QuotaEnforcement;
  /** Bật hoặc tắt "Áp dụng khi sinh đề". */
  onChange?: (value: QuotaEnforcement) => void;
  /** Chiều đã khai ít nhất một ô; chiều để trống hiện Chưa khai báo. */
  declared?: boolean;
  /** Lý do khóa nút áp dụng: phân bố theo lệnh hỏi, hoặc chỉ tiêu nhiều môn (chỉ đối chiếu). */
  lockReason?: Extract<LockReasonCode, "promptBasis" | "multiSubject">;
}

interface ToggleEnforcementProps {
  mode: "TOGGLE";
  /** Tên bảng đứng trước nhãn, để đọc màn hình phân biệt các nhóm radio cùng trang. */
  legend: ReactNode;
  name: string;
  value: QuotaEnforcement;
  onChange: (value: QuotaEnforcement) => void;
  basis?: QuotaBasis;
  lockRequiredReason?: string;
  disabled?: boolean;
}

type EnforcementControlProps = SubjectEnforcementProps | ToggleEnforcementProps;

export function EnforcementControl(props: EnforcementControlProps) {
  return props.mode === "TOGGLE" ? <ToggleEnforcement {...props} /> : <SubjectEnforcement {...props} />;
}

function SubjectEnforcement({ name, value, onChange, declared = true, lockReason }: SubjectEnforcementProps) {
  const t = useTranslations("exams.subjectForm.common.enforcement");
  const switchId = useId();
  const reasonId = useId();

  const group = (children: ReactNode) => (
    <div role="group" aria-label={t("legend", { name })} data-enforcement-mode="SWITCH" className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1">
      {children}
    </div>
  );

  if (!declared && lockReason === undefined) {
    return group(<Chip variant="tag" className="w-fit">{t("notDeclared")}</Chip>);
  }

  const applied = value === "REQUIRED";
  return group(
    <>
      <Chip variant="tag" className="w-fit">
        {applied ? t("required") : t("referenceOnly")}
      </Chip>
      <span className="inline-flex flex-wrap items-center gap-2">
        <Switch
          id={switchId}
          checked={applied}
          disabled={lockReason !== undefined}
          aria-describedby={lockReason ? reasonId : undefined}
          onCheckedChange={(checked) => onChange?.(checked ? "REQUIRED" : "REFERENCE")}
        />
        <label htmlFor={switchId} className="cursor-pointer text-label font-medium text-text-secondary">
          {t("apply")}
        </label>
      </span>
      {lockReason && <LockReason code={lockReason} id={reasonId} className="w-full justify-end" />}
    </>,
  );
}

function ToggleEnforcement({
  legend,
  name,
  value,
  onChange,
  basis,
  lockRequiredReason,
  disabled = false,
}: ToggleEnforcementProps) {
  const t = useTranslations("exams.allocation.enforcement");
  const reasonId = useId();
  const reason = lockRequiredReason ?? (!canRequire(basis) ? t("basisLocked") : null);
  const requiredLocked = reason !== null;

  const options: Array<{ value: QuotaEnforcement; label: string; locked: boolean }> = [
    { value: "REQUIRED", label: t("REQUIRED"), locked: requiredLocked },
    { value: "REFERENCE", label: t("REFERENCE"), locked: false },
  ];
  return (
    <fieldset className="flex min-w-0 flex-col gap-1" disabled={disabled} aria-describedby={requiredLocked ? reasonId : undefined}>
      <legend className="sr-only">{richNodes(t, "legend", { name: legend })}</legend>
      <div className="inline-flex w-fit rounded-md border border-border bg-subtle p-0.5">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              className={cn(
                "relative flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-3 text-label font-medium transition-colors duration-150 motion-reduce:transition-none",
                "pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:inset-x-0",
                checked ? "bg-surface font-semibold text-primary-text shadow-sm" : "text-text-secondary hover:text-text",
                option.locked && !checked && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                disabled={option.locked && !checked}
                onChange={() => onChange(option.value)}
                className={cn("size-4 shrink-0 accent-primary-fill", focusRing)}
              />
              {option.label}
            </label>
          );
        })}
      </div>
      {requiredLocked && (
        <p id={reasonId} className="text-caption text-text-muted">
          {reason}
        </p>
      )}
    </fieldset>
  );
}
