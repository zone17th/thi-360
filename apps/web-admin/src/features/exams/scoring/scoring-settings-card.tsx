"use client";

import { Button, Card, FormField, IconButton, Input, Select } from "@thi360/ui";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { DecimalInput } from "./decimal-input";
import { BAND_BASES, ROUNDING_MODES, type ScoringIssue, type ScoringSettings } from "./types";

const SCALES = [0, 1, 2, 3, 4] as const;

/** Thiết lập cấp bài: làm tròn điểm cuối (một lần, sau khi cộng chính xác) và band theo điểm. */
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FormField label={t("scale")}>
          {(props) => (
            <Select
              id={props.id}
              disabled={disabled}
              value={String(settings.scale)}
              options={SCALES.map((scale) => ({ value: String(scale), label: t("scaleOption", { scale }) }))}
              onValueChange={(value) => onChange({ ...settings, scale: Number(value) })}
            />
          )}
        </FormField>
        <FormField label={t("roundingMode")}>
          {(props) => (
            <Select
              id={props.id}
              disabled={disabled}
              value={settings.roundingMode}
              options={ROUNDING_MODES.map((mode) => ({ value: mode, label: t(`roundingModes.${mode}`) }))}
              onValueChange={(value) => {
                const mode = ROUNDING_MODES.find((candidate) => candidate === value);
                if (mode) onChange({ ...settings, roundingMode: mode });
              }}
            />
          )}
        </FormField>
        <FormField label={t("bandBasis")}>
          {(props) => (
            <Select
              id={props.id}
              disabled={disabled || settings.bands.length === 0}
              value={settings.bandBasis}
              options={BAND_BASES.map((basis) => ({ value: basis, label: t(`bandBases.${basis}`) }))}
              onValueChange={(value) => {
                const basis = BAND_BASES.find((candidate) => candidate === value);
                if (basis) onChange({ ...settings, bandBasis: basis });
              }}
            />
          )}
        </FormField>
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
