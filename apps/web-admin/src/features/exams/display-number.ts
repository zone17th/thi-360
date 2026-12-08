export const DISPLAY_NUMBER_FORMAT = { maximumFractionDigits: 2 } as const;

export const SCORE_DISPLAY_DECIMALS = 4;

/** Định dạng hiển thị điểm (UNI-3077): tối đa 4 chữ số thập phân, không đệm số 0 thừa. */
export const SCORE_DISPLAY_FORMAT = { maximumFractionDigits: SCORE_DISPLAY_DECIMALS } as const;

export function roundForDisplay(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundScoreForDisplay(value: number): number {
  if (!Number.isFinite(value)) return value;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const factor = 10 ** SCORE_DISPLAY_DECIMALS;
  const scaled = Number(`${abs}e${SCORE_DISPLAY_DECIMALS}`);
  const rounded = Number.isFinite(scaled)
    ? Math.round(scaled) / factor
    : Math.round(abs * factor) / factor;
  const result = sign * rounded;
  return result === 0 ? 0 : result;
}

export function formatDisplayScore(
  format: { number: (value: number, options?: typeof SCORE_DISPLAY_FORMAT) => string },
  value: number,
): string {
  return format.number(roundScoreForDisplay(value), SCORE_DISPLAY_FORMAT);
}
