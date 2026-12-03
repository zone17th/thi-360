import type { Format } from "./papers";

const soft = "var(--art-soft)";
const paper = "var(--art-paper)";
const glow = "var(--art-glow)";

function Sequence() {
  return (
    <>
      <path d="M24 119H437" stroke={soft} opacity=".54" />
      <path d="M44 98L320 56" fill="none" stroke={soft} strokeWidth="2.4" />
      <path d="M320 56L412 42" fill="none" stroke={glow} strokeWidth="2.4" strokeDasharray="4 6" strokeLinecap="round" />
      {[5, 8, 11, 14, "?"].map((term, i) => {
        const x = 44 + 92 * i;
        const y = 98 - 14 * i;
        return (
          <g key={term}>
            <path d={`M${x} ${y + 9}V114`} stroke={soft} opacity=".52" strokeDasharray="2 4" />
            <path d={`M${x} 115v8`} stroke={soft} strokeWidth="1.5" />
            {term === "?"
              ? <circle cx={x} cy={y} r="7" fill="none" stroke={glow} strokeWidth="2.4" />
              : <circle cx={x} cy={y} r="4.8" fill={paper} />}
            <text x={x} y={y - 13} fontSize="23" fill="currentColor" style={{ color: term === "?" ? glow : paper }}>
              {term}
            </text>
          </g>
        );
      })}
      <text x="23" y="27" fontSize="24" fontStyle="italic" textAnchor="start" fill="currentColor" style={{ color: paper }}>
        uₙ = 3n + 2
      </text>
    </>
  );
}

function Groups() {
  return (
    <>
      <path d="M24 113H438" stroke={soft} strokeWidth="1.4" />
      <path d="M24 79H438M24 45H438" stroke={soft} opacity=".27" strokeDasharray="2 5" />
      {[12, 18, 15, 23].map((students, i) => {
        const x = 58 + 100 * i;
        const height = students * 3.45;
        const y = 112 - height;
        const ink = i === 3 ? glow : soft;
        return (
          <g key={students}>
            <rect x={x} y={y} width="43" height={height} fill={ink} fillOpacity=".22" />
            <path d={`M${x} ${y}h43`} stroke={ink} strokeWidth="3" />
            <path d={`M${x} ${y + 2}V112 M${x + 43} ${y + 2}V112`} stroke={ink} opacity=".55" />
            <text x={x + 21.5} y={y - 7} fill="currentColor" style={{ color: ink }} fontSize="21">{students}</text>
            <text x={x + 21.5} y="135" fill="currentColor" style={{ color: soft }} fontSize="17">
              {["I", "II", "III", "IV"][i]}
            </text>
          </g>
        );
      })}
    </>
  );
}

function Circuit() {
  return (
    <>
      <g fill="none" stroke={soft} strokeWidth="2.6" strokeLinejoin="round">
        <path d="M90 64V34H255 M335 34H391V112H90V75" />
        <path d="M72 64h36M80 75h20" stroke={glow} strokeWidth="3.5" />
        <rect x="255" y="24" width="80" height="20" stroke={paper} />
        <path d="M136 34h36m-9-5 9 5-9 5" stroke={glow} />
      </g>
      <g fill="currentColor" style={{ color: paper }}>
        <circle cx="90" cy="34" r="3.5" />
        <circle cx="391" cy="112" r="3.5" />
        <text x="295" y="73" fontSize="23" fill="currentColor">6 Ω</text>
      </g>
      <g fill="currentColor" style={{ color: glow }} fontSize="21">
        <text x="32" y="77" fill="currentColor">12 V</text>
        <text x="153" y="24" fontStyle="italic" fill="currentColor">I</text>
      </g>
      <g fill="currentColor" style={{ color: soft }} fontSize="16">
        <text x="107" y="57" fill="currentColor">+</text>
        <text x="107" y="90" fill="currentColor">−</text>
      </g>
    </>
  );
}

export function SampleDiagram({ format, label }: { format: Format; label: string }) {
  return (
    <svg viewBox="0 0 460 142" role="img" aria-label={label} focusable="false" textAnchor="middle">
      {format === "full" ? <Sequence /> : format === "part" ? <Groups /> : <Circuit />}
    </svg>
  );
}
