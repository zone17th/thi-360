import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import art from "./benefits.module.css";

function GraphPaper({ from, to, children }: { from: string; to?: string; children: ReactNode }) {
  const id = useId();
  return (
    <svg viewBox="0 0 420 224" className={art.panel} aria-hidden="true" focusable="false" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        {to && (
          <linearGradient id={`${id}-wash`} x2=".9" y2="1">
            <stop stopColor={from} /><stop offset="1" stopColor={to} />
          </linearGradient>
        )}
        <pattern id={`${id}-grid`} width="18" height="18" patternUnits="userSpaceOnUse">
          <path d="M0 18V0H18" fill="none" stroke="var(--art-paper)" strokeWidth=".7" opacity=".16" />
        </pattern>
      </defs>
      <rect width="420" height="224" fill={to ? `url(#${id}-wash)` : from} />
      <rect width="420" height="224" fill={`url(#${id}-grid)`} />
      {children}
    </svg>
  );
}

function Stopwatch() {
  const id = useId();
  return (
    <g transform="rotate(10 289 135)">
      <defs>
        <linearGradient id={id} x2=".9" y2="1">
          <stop stopColor="var(--art-gold)" /><stop offset=".333" stopColor="var(--art-bronze)" />
          <stop offset=".667" stopColor="var(--art-glow)" /><stop offset="1" stopColor="var(--art-bronze)" />
        </linearGradient>
      </defs>
      <rect x="281" y="82" width="12" height="19" rx="2" fill="var(--art-accent)" />
      <rect x="276" y="79" width="21" height="8" rx="2" fill={`url(#${id})`} />
      <circle cx="287" cy="141" r="44" fill="var(--art-deep)" />
      <circle cx="287" cy="136" r="43" fill={`url(#${id})`} stroke="var(--art-accent)" strokeWidth="1.5" />
      <circle cx="287" cy="136" r="35.5" fill="var(--art-paper)" stroke="var(--art-mid)" strokeWidth="1.4" />
      {Array.from({ length: 36 }, (_, i) => (
        <line key={i} x1="287" x2="287" y1={i % 3 === 0 ? 108 : 105.5} y2="103" transform={`rotate(${i * 10} 287 136)`}
          stroke="var(--art-body)" strokeWidth={i % 3 === 0 ? 1.5 : 0.75} />
      ))}
      <path d="M287 136l-10 8" stroke="var(--art-body)" strokeWidth="2.3" />
      <path className={art.hand} d="M287 143v-30" stroke="var(--art-accent)" strokeWidth="2.7" />
      <circle cx="287" cy="136" r="3.6" fill="var(--art-body)" />
    </g>
  );
}

export function PracticeStructure() {
  const t = useTranslations("landing.art.benefit");
  return (
    <GraphPaper from="var(--art-body)" to="var(--art-deep)">
      <ellipse cx="215" cy="182" rx="139" ry="17" fill="var(--art-ink)" opacity=".35" />
      <g transform="rotate(-7 189 120)">
        <g className={art.back}>
          <rect x="92" y="50" width="175" height="138" rx="6" fill="var(--art-soft)" />
          <rect x="92" y="50" width="175" height="19" rx="5" fill="var(--art-line)" />
        </g>
        <g className={art.middle}>
          <rect x="82" y="43" width="178" height="140" rx="5" fill="var(--art-glow)" />
          <rect x="249" y="65" width="18" height="23" rx="3" fill="var(--art-gold)" />
        </g>
        <g className={art.top}>
          <rect x="70" y="40" width="180" height="141" rx="5" fill="var(--art-gold)" />
          <rect x="70" y="36" width="180" height="142" rx="5" fill="var(--art-paper)" />
          <rect x="70" y="36" width="9" height="142" rx="2" fill="var(--art-gold)" />
          <text x="90" y="55" fontSize="8" fill="var(--art-mid)">THI 360 / HSA</text>
          <path d="M89 61h143" stroke="var(--art-gold)" />
          <text x="88" y="84" fontSize="21" fill="var(--art-deep)" className={art.title}>{t("full")}</text>
          {(["math", "language", "elective"] as const).map((key, i) => (
            <g key={key} transform={`translate(0 ${92 + i * 25})`}>
              <rect x="87" width="144" height="20" rx="3" fill={i === 2 ? "var(--art-glow)" : "var(--art-light)"} />
              <text x="93" y="13" fontSize="8" fill="var(--art-mid)">0{i + 1}</text>
              <text x="115" y="13" fontSize="8.5">{t(key)}</text>
              <text x="221" y="14" fontSize="11" className={art.title} textAnchor="end">{i === 0 ? 75 : 60}′</text>
            </g>
          ))}
        </g>
      </g>
      <Stopwatch />
    </GraphPaper>
  );
}

export function PracticeSections() {
  const t = useTranslations("landing.art.benefit");
  return (
    <GraphPaper from="var(--art-soft)">
      <ellipse cx="209" cy="181" rx="147" ry="15" fill="var(--art-mid)" opacity=".22" />
      <g transform="rotate(-9 193 132)" fill="var(--art-mid)">
        <g className={art.fileBack}>
          <rect x="72" y="62" width="185" height="111" rx="6" /><rect x="77" y="54" width="66" height="23" rx="5" />
          <text x="87" y="68" fontSize="8" fill="var(--art-glow)">01 · FULL</text>
        </g>
        <rect x="93" y="70" width="188" height="108" rx="6" /><rect x="160" y="59" width="65" height="21" rx="5" />
        <text x="170" y="73" fontSize="8" fill="var(--art-paper)">{t("subjectTab")}</text>
      </g>
      <g transform="rotate(-5 205 120)">
        <g className={art.fileLift}>
          <rect x="108" y="63" width="187" height="113" rx="5" fill="var(--art-mid)" />
          <rect x="108" y="59" width="187" height="112" rx="5" fill="var(--art-paper)" />
          <rect x="116" y="49" width="74" height="21" rx="4" fill="var(--art-gold)" />
          <text x="125" y="62" fontSize="8" fill="var(--art-umber)">02 / PART</text>
          <text x="125" y="87" fontSize="23" className={art.title}>{t("mathTitle")}</text>
          <text x="126" y="105" fontSize="8" fill="var(--art-mid)">{t("mathFacts")}</text>
          <path d="M125 112h152" stroke="var(--art-soft)" />
          {[15, 23, 18, 30].map((height, i) => (
            <rect key={height} x={128 + i * 17} y={155 - height} width="10" height={height} rx="1"
              fill={["var(--art-line)", "var(--art-line)", "var(--art-mid)", "var(--art-body)"][i]} />
          ))}
          <path d="M125 157h72" stroke="var(--art-line)" />
          <path d="M213 130h57m-57 8h41m-41 8h49" stroke="var(--art-line)" strokeWidth="2" />
        </g>
      </g>
      <path className={art.pointer} d="M282 160l-3 -26 23 14-11 2 8 12-6 3-8-13z" fill="var(--art-paper)" stroke="var(--art-body)" strokeWidth="3" paintOrder="stroke fill" />
      <g className={art.confirm}>
        <circle cx="298" cy="65" r="16" fill="var(--art-body)" /><path d="m291 65 4 5 10-11" fill="none" stroke="var(--art-paper)" strokeWidth="2.6" />
      </g>
    </GraphPaper>
  );
}

const history = [
  { x: 100, y: 143, score: 82 },
  { x: 167, y: 125, score: 104 },
  { x: 234, y: 105, score: 118 },
] as const;

export function PracticeHistory() {
  const t = useTranslations("landing.art.benefit");
  return (
    <GraphPaper from="var(--art-bronze)" to="var(--art-umber)">
      <ellipse cx="218" cy="180" rx="137" ry="16" fill="var(--art-umber)" opacity=".34" />
      <g transform="rotate(-4 194 112)">
        <rect x="69" y="49" width="227" height="133" rx="5" fill="var(--art-gold)" />
        <rect x="65" y="43" width="226" height="135" rx="5" fill="var(--art-paper)" />
        <rect x="65" y="43" width="226" height="21" rx="5" fill="var(--art-glow)" />
        <text x="79" y="57" fontSize="8" fill="var(--art-bronze)">THI 360 / HSA</text>
        <text x="78" y="85" fontSize="17" className={art.title} fill="var(--art-umber)">{t("history")}</text>
        <g fill="none" stroke="var(--art-gold)">
          <path d="M88 100h180M88 121h180M88 141h180" strokeWidth=".8" strokeDasharray="3 4" />
          <path d="M99 99v55M166 99v55M233 99v55" strokeWidth=".7" />
          <path d="M86 97v58h185" stroke="var(--art-accent)" />
        </g>
        <path className={art.area} d="M100 143L167 125L234 105v49H100z" fill="var(--art-soft)" opacity=".33" />
        <path className={art.trend} d="M100 143L167 125L234 105" fill="none" stroke="var(--art-body)" strokeWidth="3.1" pathLength="1" />
        {history.map(({ x, y, score }, index) => (
          <g key={x} textAnchor="middle">
            <g className={art.point} style={{ animationDelay: `${230 + index * 400}ms` }}>
              <circle cx={x} cy={y} r="4" fill="var(--art-glow)" stroke="var(--art-mid)" strokeWidth="2" />
              <text x={x} y={y - 8} fontSize="9">{score}</text>
            </g>
            <text x={x} y="167" fontSize="8" fill="var(--art-bronze)">0{index + 1}</text>
          </g>
        ))}
      </g>
      <g className={art.medal} textAnchor="middle">
        <circle cx="298" cy="145" r="33" fill="var(--art-umber)" opacity=".62" />
        <circle cx="296" cy="141" r="33" fill="var(--art-gold)" stroke="var(--art-glow)" strokeWidth="1.5" />
        <circle cx="296" cy="141" r="27" fill="none" stroke="var(--art-bronze)" />
        <text x="296" y="145" fontSize="22" className={art.title} fill="var(--art-umber)">118</text>
        <text x="296" y="157" fontSize="8" fill="var(--art-bronze)">/ 150</text>
      </g>
    </GraphPaper>
  );
}
