import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { sequenceAnswer, sequenceChoices } from "../hsa-sample";
import art from "./journey.module.css";

function StationArt({ warm = false, children }: { warm?: boolean; children: ReactNode }) {
  const shadow = warm ? "var(--art-accent)" : "var(--art-line)";
  return (
    <svg className={art.panel} viewBox="0 0 300 184" aria-hidden="true" focusable="false" strokeLinejoin="round">
      <rect width="300" height="184" fill={warm ? "var(--art-glow)" : "var(--art-light)"} />
      <path d="M0 100h300" stroke={shadow} strokeDasharray="2 5" opacity=".75" />
      <ellipse cx="151" cy="158" rx="92" ry="11" fill={shadow} opacity=".35" />
      {children}
    </svg>
  );
}

function Stamp({ x, y, radius }: { x: number; y: number; radius: number }) {
  return (
    <g className={art.stamp}>
      <circle cx={x} cy={y} r={radius} fill="var(--art-body)" />
      <path d={`m${x - radius * .44} ${y} l${radius * .29} ${radius * .31} ${radius * .60} ${-radius * .66}`}
        fill="none" stroke="var(--art-paper)" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  );
}

export function ChooseExam() {
  const t = useTranslations("landing.art.journey");
  return (
    <StationArt>
      <g transform="rotate(-6 146 110)">
        <rect x="62" y="34" width="156" height="132" rx="6" fill="var(--art-soft)" />
        <rect x="67" y="28" width="156" height="132" rx="6" fill="var(--art-glow)" />
        <g className={art.pick}>
          <rect x="72" y="24" width="158" height="134" rx="5" fill="var(--art-line)" />
          <rect x="72" y="20" width="158" height="134" rx="5" fill="var(--art-paper)" />
          <rect x="72" y="20" width="158" height="49" rx="5" fill="var(--art-body)" />
          <text x="82" y="37" fontSize="8" className={art.code} fill="var(--art-glow)">HSA / FULL</text>
          <text x="82" y="58" fontSize="20" fill="var(--art-paper)">{t("sample")}</text>
          {[5, 8, 11, 14, 17].map((rx) => (
            <ellipse key={rx} cx="207" cy="43" rx={rx} ry="16" fill="none" stroke="var(--art-line)" strokeWidth=".8" transform="rotate(-23 207 43)" />
          ))}
          <text x="83" y="84" fontSize="8" className={art.code}>{t("samplePaper")}</text>
          <text x="83" y="101" fontSize="10">{t("facts")}</text>
          <path d="M83 109h133" stroke="var(--art-soft)" />
          <text x="83" y="134" fontSize="14">{t("price")}</text>
          <rect x="162" y="119" width="53" height="20" rx="4" fill="var(--art-light)" />
          <text x="188" y="132" textAnchor="middle" fontSize="8">{t("attempts")}</text>
        </g>
      </g>
      <path className={art.cursor} d="M221 151l-5-29 25 15-12 3 7 11-5 4-8-13z" fill="var(--art-glow)" stroke="var(--art-body)" strokeWidth="2.1" />
      <Stamp x={226} y={48} radius={11} />
    </StationArt>
  );
}

const receiptEdge = "M103 29H245V154l-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-4-4z";

export function PayForExam() {
  const t = useTranslations("landing.art.journey");
  return (
    <StationArt warm>
      <g transform="rotate(-9 94 94)">
        <rect x="40" y="54" width="105" height="88" rx="7" fill="var(--art-line)" />
        <rect x="40" y="49" width="105" height="88" rx="7" fill="var(--art-body)" />
        <circle cx="71" cy="78" r="11" fill="var(--art-soft)" />
        <path d="M54 103q17-23 34 0" fill="none" stroke="var(--art-soft)" strokeWidth="5" strokeLinecap="round" />
        <text x="53" y="120" fontSize="8" className={art.code} fill="var(--art-glow)">{t("account")}</text>
      </g>
      <g transform="rotate(4 174 96)">
        <g className={art.receipt}>
          <path d={receiptEdge} transform="translate(1 3)" fill="var(--art-gold)" />
          <path d={receiptEdge} fill="var(--art-paper)" />
          <text x="114" y="45" fontSize="8" className={art.code}>{t("receipt")}</text>
          <text x="114" y="65" fontSize="18">VNPAY</text>
          <path d="M114 74h119" stroke="var(--art-soft)" strokeDasharray="3 3" />
          <text x="114" y="91" fontSize="8" className={art.code}>HSA / FULL</text>
          <text x="114" y="111" fontSize="17">{t("total")}</text>
          <rect x="114" y="120" width="111" height="18" rx="3" fill="var(--art-light)" />
          <text x="169" y="132" textAnchor="middle" fontSize="9">{t("paid")}</text>
        </g>
      </g>
      <Stamp x={245} y={49} radius={16} />
    </StationArt>
  );
}

export function TakeExam() {
  const t = useTranslations("landing.art.journey");
  return (
    <StationArt>
      <g transform="rotate(-2 151 91)">
        <rect x="42" y="29" width="214" height="130" rx="7" fill="var(--art-line)" />
        <rect x="42" y="24" width="214" height="130" rx="7" fill="var(--art-paper)" />
        <rect x="42" y="24" width="214" height="25" rx="6" fill="var(--art-body)" />
        <text x="53" y="40" fontSize="8" className={art.code} fill="var(--art-glow)">HSA / FULL</text>
        <text x="244" y="40" fontSize="9" className={art.code} textAnchor="end" fill="var(--art-paper)">74:52</text>
        <text x="54" y="65" fontSize="8" className={art.code}>{t("question")}</text>
        <text x="54" y="87" fontSize="17">uₙ = 3n + 2</text><text x="54" y="106" fontSize="12">u₅ = ?</text>
        {sequenceChoices.map(({ letter, value }, i) => {
          const selected = letter === sequenceAnswer.letter;
          return (
            <g key={letter} transform={`translate(${54 + i * 48} 117)`}>
              <rect width="44" height="23" rx="3" fill={selected ? "var(--art-body)" : "var(--art-glow)"} className={selected ? art.answer : undefined} />
              <text x="22" y="15" fontSize="9" textAnchor="middle" fill={selected ? "var(--art-paper)" : undefined}>{letter} {value}</text>
            </g>
          );
        })}
      </g>
      <g className={art.pen}>
        <g transform="translate(167 130) rotate(31)">
          <path d="M0 0l-3.5-11v-45h7v45z" fill="var(--art-accent)" stroke="var(--art-bronze)" />
          <path d="M-3.5-11h7L0 0z" fill="var(--art-gold)" /><path d="M-1.1-3.5h2.2L0 0z" fill="var(--art-body)" />
          <path d="M-2-51v36" stroke="var(--art-glow)" strokeWidth="1.5" /><rect x="-3.5" y="-57" width="7" height="7" fill="var(--art-line)" />
        </g>
      </g>
    </StationArt>
  );
}

const sampleScores = [42, 38, 38] as const;
const total = sampleScores.reduce((sum, score) => sum + score, 0);
const maximum = sampleScores.length * 50;

export function ReviewScore() {
  const t = useTranslations("landing.art.journey");
  return (
    <StationArt warm>
      <g transform="rotate(3 150 96)">
        <rect x="56" y="33" width="190" height="132" rx="6" fill="var(--art-gold)" />
        <rect x="56" y="28" width="190" height="132" rx="6" fill="var(--art-paper)" />
        <text x="68" y="46" fontSize="8" className={art.code}>HSA / FULL</text>
        <path d="M68 54h163" stroke="var(--art-soft)" />
        <text x="68" y="73" fontSize="15">{t("result")}</text>
        {sampleScores.map((score, i) => (
          <g key={i} transform={`translate(0 ${88 + i * 20})`}>
            <text x="69" y="6" className={art.code} fontSize="8">0{i + 1}</text>
            <rect x="89" width="66" height="7" rx="2" fill="var(--art-glow)" />
            <rect x="89" width={66 * score / 50} height="7" rx="2" fill={["var(--art-mid)", "var(--art-line)", "var(--art-accent)"][i]}
              className={art.bar} style={{ animationDelay: `calc(var(--station-delay) + ${i * 120}ms)` }} />
            <text x="163" y="6" fontSize="9" className={art.code} fill="var(--art-body)">{score}</text>
          </g>
        ))}
        <circle cx="204" cy="106" r="23" fill="var(--art-glow)" />
        <circle cx="204" cy="106" r="20" fill="none" stroke="var(--art-soft)" strokeWidth="3" />
        <circle className={art.ring} cx="204" cy="106" r="20" fill="none" pathLength="100" stroke="var(--art-mid)" strokeWidth="3.4"
          strokeLinecap="round" strokeDasharray={`${total / maximum * 100} 100`} transform="rotate(-90 204 106)" />
        <text x="204" y="109" fontSize="15" textAnchor="middle">{total}</text>
        <text x="204" y="119" fontSize="6.5" textAnchor="middle" className={art.code}>/ {maximum}</text>
        <path d="M68 139h163" stroke="var(--art-soft)" strokeWidth=".8" strokeDasharray="2 3" />
        <text x="68" y="151" fontSize="7.5" className={art.code}>{t("graded")}</text>
      </g>
      <Stamp x={241} y={42} radius={13} />
    </StationArt>
  );
}
