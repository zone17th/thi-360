"use client";

import { focusRingInset } from "@thi360/ui";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { papers, type Paper } from "./papers";
import { SampleQuestion } from "./sample-question";
import { useFolioNavigation } from "./use-folio-navigation";
import styles from "./folio.module.css";

function Specification({ paper, id }: { paper: Paper; id: string }) {
  const t = useTranslations("landing.folio");
  const hero = useTranslations("landing.hero.formats");
  const countQuestions = useTranslations("attempt.subjects");
  const questions = paper.rows.reduce((count, row) => count + row.questions, 0);
  const metrics = [
    [questions, t("units.questions")],
    paper.minutes === null ? [1, t("units.subject")] : [paper.minutes, t("units.minutes")],
    [paper.points, t("units.points")],
  ] as const;
  return (
    <div className={styles.specification}>
      <div className={styles.body}>
        <div className={styles.mast}><b>HSA</b><span>{t("assessment")}</span></div>
        <div className={styles.intro}>
          <h3>{t(`${paper.key}.title`)}</h3>
          <p>{hero(`${paper.key}.description`)}</p>
        </div>
        <ul className={styles.metrics}>
          {metrics.map(([amount, unit]) => <li key={unit}><b>{amount}</b> <span>{unit}</span></li>)}
        </ul>
        <section className={styles.structure} aria-labelledby={`${id}-structure`}>
          <h4 id={`${id}-structure`}>{t("structure")}</h4>
          <ul>
            {paper.rows.map((row) => (
              <li key={row.name}>
                <span>{t(row.name)}</span>
                <b>
                  {countQuestions("questionCount", { count: row.questions })}
                  {"minutes" in row && ` · ${row.minutes} ${t("units.minutes")}`}
                </b>
              </li>
            ))}
          </ul>
          <p>{t(`${paper.key}.note`)}</p>
        </section>
      </div>
    </div>
  );
}

export function FormatFolio() {
  const t = useTranslations("landing.folio");
  const title = useTranslations("landing.hero")("formatsTitle");
  const id = useId();
  const { active, announced, track, pin, tabs, sheets, runway, select, handlers } = useFolioNavigation(papers.length);
  const heading = `${id}-formats-title`;
  const announcedPaper = announced === null ? undefined : papers[announced];
  return (
    <section id="formats" className={styles.folio} aria-labelledby={heading}>
      <div className={styles.track} ref={track}>
        <div className={styles.pin} ref={pin} {...handlers}>
          <div className={styles.bar}>
            <h2 id={heading}>{title}</h2>
            <div className={styles.tabs} role="tablist" aria-labelledby={heading}>
              {papers.map(({ key }, i) => (
                <button
                  key={key}
                  ref={(node) => { if (node) tabs.current[i] = node; }}
                  type="button"
                  role="tab"
                  id={`${id}-${key}-tab`}
                  className={focusRingInset}
                  aria-controls={`${id}-${key}`}
                  aria-selected={i === active}
                  tabIndex={i === active ? 0 : -1}
                  onClick={() => select(i)}
                >
                  {t(`${key}.tab`)}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.book}>
            {papers.map((paper, i) => {
              const panel = `${id}-${paper.key}`;
              const selected = i === active;
              return (
                <article
                  key={paper.key}
                  ref={(node) => { if (node) sheets.current[i] = node; }}
                  id={panel}
                  role="tabpanel"
                  data-format={paper.key}
                  className={`${styles.sheet} ${focusRingInset}`}
                  aria-labelledby={`${panel}-tab`}
                  aria-hidden={!selected}
                  inert={!selected}
                  tabIndex={selected ? 0 : -1}
                >
                  <Specification paper={paper} id={panel} />
                  <SampleQuestion format={paper.key} id={panel} />
                </article>
              );
            })}
          </div>
          <span className="sr-only" role="status">
            {announcedPaper && t(`${announcedPaper.key}.title`)}
          </span>
        </div>
        <div className={styles.runway} ref={runway} aria-hidden="true" />
      </div>
    </section>
  );
}
