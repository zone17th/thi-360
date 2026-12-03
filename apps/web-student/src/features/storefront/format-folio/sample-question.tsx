import { Button, Input, focusRing } from "@thi360/ui";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { touchFieldText } from "@/lib/styles";
import { formatLocaleNumber } from "../format";
import { sequenceAnswer, sequenceChoices } from "../hsa-sample";
import { SampleDiagram } from "./diagrams";
import type { Format } from "./papers";
import styles from "./folio.module.css";

function Feedback({ id, format, correct }: { id: string; format: Format; correct: boolean | null }) {
  const t = useTranslations("landing.folio");
  return (
    <output id={id} className={styles.feedback} data-correct={correct ?? undefined} aria-live="polite">
      {correct !== null && t(correct ? `${format}.correct` : "retry")}
    </output>
  );
}

function ChoiceAnswer({ format, id }: { format: "full" | "subject"; id: string }) {
  const locale = useLocale();
  const [selected, setSelected] = useState<number | null>(null);
  const sequence = format === "full";
  const correct = selected === null ? null : selected === (sequence ? sequenceAnswer.value : 2);
  return (
    <>
      <div className={styles.choices} role="group" aria-labelledby={`${id}-question`}>
        {(sequence ? sequenceChoices.map(({ value }) => value) : [0.5, 2, 6, 72]).map((value, i) => (
          <button
            key={value}
            type="button"
            className={focusRing}
            aria-pressed={selected === value}
            data-correct={selected === value ? correct : undefined}
            onClick={() => setSelected(value)}
          >
            <span>{String.fromCharCode(65 + i)}</span>
            {formatLocaleNumber(value, locale)}{!sequence && " A"}
          </button>
        ))}
      </div>
      <Feedback id={`${id}-feedback`} format={format} correct={correct} />
    </>
  );
}

function MeanAnswer({ id }: { id: string }) {
  const t = useTranslations("landing.folio");
  const [answer, setAnswer] = useState("");
  const [correct, setCorrect] = useState<boolean | null>(null);
  return (
    <>
      <form
        className={styles.entry}
        aria-labelledby={`${id}-question`}
        onSubmit={(event) => {
          event.preventDefault();
          setCorrect(/^17(?:[.,]0+)?$/.test(answer.trim()));
        }}
      >
        <label htmlFor={`${id}-answer`}>{t("students")}</label>
        <div>
          <Input
            id={`${id}-answer`}
            className={touchFieldText}
            value={answer}
            name="answer"
            inputMode="decimal"
            autoComplete="off"
            required
            aria-invalid={correct === null ? undefined : !correct}
            aria-describedby={`${id}-feedback`}
            onChange={(event) => {
              setAnswer(event.target.value);
              setCorrect(null);
            }}
          />
          <Button type="submit">{t("check")}</Button>
        </div>
      </form>
      <Feedback id={`${id}-feedback`} format="part" correct={correct} />
    </>
  );
}

export function SampleQuestion({ format, id }: { format: Format; id: string }) {
  const t = useTranslations("landing.folio");
  return (
    <section className={styles.question} aria-labelledby={`${id}-question`}>
      <div className={styles.body}>
        <div className={styles.mast}>
          <b>{t("sample")}</b>
          <span>{t(format === "subject" ? "subject.title" : `${format}.sampleSubject`)}</span>
        </div>
        <div className={styles.figure}>
          <SampleDiagram format={format} label={t(`${format}.diagram`)} />
        </div>
        <h4 id={`${id}-question`}>{t(`${format}.question`)}</h4>
        {format === "part" ? <MeanAnswer id={id} /> : <ChoiceAnswer format={format} id={id} />}
      </div>
    </section>
  );
}
