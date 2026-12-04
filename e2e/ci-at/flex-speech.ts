export type Copy = { phrase: string; cleared: number; observed: number };
export const fold = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
export function copied(output: string): Copy {
  const data = JSON.parse(output);
  const counter = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 0xffffffff;
  if (!data || !counter(data.cleared) || !counter(data.observed) || data.cleared === data.observed ||
      typeof data.phrase !== "string" || !data.phrase.trim() || data.phrase.length > 8192) throw Error("Invalid speech receipt");
  return data;
}
// A new line containing the expected speech must be present. Appending unrelated text to an old line is insufficient.
export function newUtterance(before: Copy, after: Copy, matches: (line: string) => boolean) {
  if (before.observed === after.observed || before.cleared === after.cleared) return;
  const priorLines = before.phrase.split(/[\r\n]+/);
  const allPrior = priorLines.map(fold);
  const matchedPrior = priorLines.filter(matches).map(fold).filter(Boolean);
  return after.phrase.split(/[\r\n]+/).map(s => s.trim()).reverse().find(s =>
    !!s && s.length <= 512 && !allPrior.some(old => old.includes(fold(s))) &&
    !matchedPrior.some(old => fold(s).includes(old)) && !/copied last phrase to clipboard/i.test(s) && matches(s));
}
export function buttonSpeech(label: string, other: string) {
  return (line: string) => fold(line).includes(fold(label)) && /\bbutton\b/i.test(line) && !fold(line).includes(fold(other));
}
