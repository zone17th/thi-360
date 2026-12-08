"use client";

import { Button, Card, FormField, IconButton, Input } from "@thi360/ui";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { DecimalInput } from "./decimal-input";
import type { ScoringIssue, ScoringSettings } from "./types";

/** Thiết lập cấp bài: band theo điểm. Điểm cuối là tổng chính xác, không làm tròn (UNI-3077). */
export function ScoringSettingsCard({
  settings,
  disabled,
  issues,
  onChange,
}: {
  settings: ScoringSettings;
  disabled: boolean;
  issues: readonly ScoringIssue[];
  onChange: (settings: ScoringSettings) => void;
}) {
  const t = useTranslations("exams.scoring.settings");
  const tScoring = useTranslations("exams.scoring");
  const setBand = (index: number, patch: Partial<ScoringSettings["bands"][number]>) =>
    onChange({ ...settings, bands: settings.bands.map((band, at) => (at === index ? { ...band, ...patch } : band)) });

  return (
    <Card className="flex flex-col gap-4" data-testid="scoring-settings">
      <div className="flex flex-col gap-1">
        <h3 className="text-h4 font-semibold text-text-primary">{t("title")}</h3>
        <p className="text-caption text-text-muted">{t("description")}</p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-body font-medium text-text-primary">{t("bands")}</legend>
        {settings.bands.length === 0 ? <p className="text-caption text-text-muted">{t("noBands")}</p> : null}
        {settings.bands.map((band, index) => (
          <div key={index} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]" data-testid="scoring-band">
            <FormField label={t("bandFrom")}>
              {(props) => <DecimalInput {...props} disabled={disabled} value={band.from} onValueChange={(from) => setBand(index, { from })} />}
            </FormField>
            <FormField label={t("bandTo")}>
              {(props) => <DecimalInput {...props} disabled={disabled} value={band.to} onValueChange={(to) => setBand(index, { to })} />}
            </FormField>
            <FormField label={t("bandLabel")}>
              {(props) => (
                <Input {...props} disabled={disabled} maxLength={60} value={band.label} onChange={(event) => setBand(index, { label: event.target.value })} />
              )}
            </FormField>
            <IconButton
              aria-label={t("removeBand", { index: index + 1 })}
              icon={<Trash2 />}
              disabled={disabled}
              onClick={() => onChange({ ...settings, bands: settings.bands.filter((_, at) => at !== index) })}
            />
          </div>
        ))}
        {!disabled ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-fit"
            onClick={() => onChange({ ...settings, bands: [...settings.bands, { from: null, to: null, label: "" }] })}
          >
            <Plus aria-hidden />
            {t("addBand")}
          </Button>
        ) : null}
        {issues.map((issue, index) => (
          <p key={`${issue.code}-${index}`} className={issue.blocking ? "text-caption text-danger" : "text-caption text-warning"}>
            {tScoring(`issues.${issue.code}`, { a0: issue.args[0] ?? "", a1: issue.args[1] ?? "" })}
          </p>
        ))}
      </fieldset>
    </Card>
  );
}
