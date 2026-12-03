import { useTranslations } from "next-intl";
import { useId } from "react";
import { sequenceAnswer, sequenceChoices } from "../hsa-sample";
import { HeroCanvas } from "./hero-canvas";
import art from "./hero.module.css";

function PrintedPaper({ stockId }: { stockId: string }) {
  const t = useTranslations("landing.art.exam");
  return (
    <g transform="translate(57 40) rotate(-7 146 175)">
      <rect y="5" width="293" height="350" rx="2" fill="var(--art-gold)" />
      <rect y="2" width="293" height="350" rx="2" fill="var(--art-glow)" />
      <rect width="293" height="350" rx="2" fill={`url(#${stockId})`} />
      <g fill="var(--art-body)">
        <rect x="17" y="17" width="8" height="8" />
        <rect x="268" y="17" width="8" height="8" />
      </g>
      <text x="34" y="24" fontSize="8.5" className={art.code}>{t("assessment")}</text>
      <path d="M17 33h259" stroke="var(--art-body)" strokeWidth="1.4" />
      <text x="17" y="68" fontSize="27" className={art.headline}>{t("title")}</text>
      <text x="18" y="88" fontSize="11" fontWeight="600">{t("summary")}</text>
      <text x="18" y="115" fontSize="9">{t("name")}</text>
      <text x="184" y="115" fontSize="9">{t("seat")}</text>
      <path d="M69 116h102m54 0h49" stroke="var(--art-line)" strokeWidth=".9" />
      <rect x="16" y="128" width="260" height="23" rx="2" fill="var(--art-body)" />
      <text x="24" y="143" fontSize="8" className={art.code} fill="var(--art-paper)">{t("part")}</text>
      <text x="18" y="174" fontSize="13" fontWeight="600">{t("question", { number: "01" })}</text>
      <text x="18" y="193" fontSize="13">{t("sequence")}</text>
      <text x="18" y="212" fontSize="13">{t("term")}</text>
      {sequenceChoices.map(({ letter, value }, i) => (
        <text key={letter} x={23 + (i % 2) * 124} y={234 + Math.floor(i / 2) * 20} fontSize="11" fontWeight="600">
          {letter}. {value}
        </text>
      ))}
      <path d="M17 266h258" stroke="var(--art-soft)" strokeWidth=".8" />
      <text x="18" y="285" fontSize="13" fontWeight="600">{t("question", { number: "02" })}</text>
      <text x="18" y="303" fontSize="11">{t("mean")}</text>
      <text x="18" y="326" fontSize="10">{t("answer")}</text>
      <rect x="70" y="313" width="63" height="18" rx="2" fill="var(--art-light)" />
      <path d="M76 326h51" stroke="var(--art-line)" strokeWidth=".9" />
    </g>
  );
}

function AnswerSlip() {
  const t = useTranslations("landing.art.exam");
  const markedColumn = sequenceChoices.indexOf(sequenceAnswer);
  return (
    <g transform="translate(343 101) rotate(8 82 120)">
      <rect x="1" y="3" width="165" height="239" rx="2" fill="var(--art-soft)" />
      <rect width="165" height="239" rx="2" fill="var(--art-light)" />
      <g fill="var(--art-body)">
        <rect x="11" y="10" width="6" height="6" />
        <rect x="148" y="10" width="6" height="6" />
      </g>
      <text x="82" y="38" textAnchor="middle" fontSize="16" fontWeight="600">{t("slip")}</text>
      <path d="M12 47h141" stroke="var(--art-body)" strokeWidth="1.2" />
      <text x="15" y="62" fontSize="8.5">{t("seatNumber")}</text>
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={16 + i * 18} y="68" width="16" height="14" fill="none" stroke="var(--art-line)" strokeWidth=".8" />
      ))}
      <rect x="11" y="94" width="143" height="17" rx="2" fill="var(--art-light)" />
      <g className={art.code} fontSize="8">
        <text x="18" y="106">{t("row")}</text>
        {sequenceChoices.map(({ letter }, column) => (
          <text key={letter} x={55 + column * 27} y="106" textAnchor="middle">{letter}</text>
        ))}
        {Array.from({ length: 7 }, (_, row) => (
          <g key={row} transform={`translate(0 ${123 + row * 15.4})`}>
            <text x="17" y="3">{String(row + 1).padStart(2, "0")}</text>
            {sequenceChoices.map(({ letter }, column) => (
              <circle key={letter} cx={55 + column * 27} r="4" fill="none" stroke="var(--art-mid)" strokeWidth=".9" />
            ))}
          </g>
        ))}
        <circle className={art.mark} cx={55 + markedColumn * 27} cy="123" r="3.3" fill="var(--art-body)" />
      </g>
      <path d="M12 227h141" stroke="var(--art-line)" strokeWidth=".7" />
    </g>
  );
}

export function ExamSheet() {
  const id = useId();
  return (
    <HeroCanvas>
      <defs>
        <linearGradient id={`${id}-stock`} x2="1" y2=".75">
          <stop offset=".6" stopColor="var(--art-paper)" /><stop offset="1" stopColor="var(--art-glow)" />
        </linearGradient>
        <linearGradient id={`${id}-pencil`}>
          <stop stopColor="var(--art-bronze)" /><stop offset=".28" stopColor="var(--art-gold)" />
          <stop offset=".57" stopColor="var(--art-gold)" /><stop offset="1" stopColor="var(--art-accent)" />
        </linearGradient>
        <linearGradient id={`${id}-metal`}>
          <stop stopColor="var(--art-line)" /><stop offset=".5" stopColor="var(--art-light)" /><stop offset="1" stopColor="var(--art-line)" />
        </linearGradient>
        <filter id={`${id}-shadow`} x="-45%" y="-100%" width="200%" height="310%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <g className={art.model}>
        <ellipse cx="282" cy="337" rx="174" ry="23" fill="var(--art-body)" opacity=".25" transform="rotate(-4 282 337)" filter={`url(#${id}-shadow)`} />
        <g className={art.rear}>
          <g transform="translate(76 45) rotate(2 146 175)">
            <rect y="3" width="289" height="340" rx="2" fill="var(--art-soft)" />
            <rect width="289" height="340" rx="2" fill="var(--art-glow)" />
            {Array.from({ length: 13 }, (_, i) => (
              <path key={i} d={`M20 ${33 + i * 22}h232m-232 6h173`} fill="none" stroke="var(--art-gold)" strokeWidth=".7" />
            ))}
          </g>
        </g>
        <g className={art.front}><PrintedPaper stockId={`${id}-stock`} /></g>
        <g className={art.slip}><AnswerSlip /></g>
        <g className={art.pencil}>
          <g transform="translate(503 234) rotate(18)">
            <path d="M2 -105h15v184L9 101 2 79Z" fill="var(--art-deep)" opacity=".2" filter={`url(#${id}-shadow)`} />
            <rect x="-6" y="-111" width="12" height="185" rx="1" fill={`url(#${id}-pencil)`} />
            <path d="M-6 74 0 94 6 74" fill="var(--art-gold)" /><path d="m-2 87 2 7 2-7" fill="var(--art-deep)" />
            <rect x="-6" y="-120" width="12" height="13" rx="2" fill="var(--art-gold)" />
            <rect x="-6" y="-111" width="12" height="11" rx="1" fill={`url(#${id}-metal)`} />
            <path d="M-5 -108H5m-10 5H5" stroke="var(--art-line)" strokeWidth=".8" />
          </g>
        </g>
      </g>
    </HeroCanvas>
  );
}
