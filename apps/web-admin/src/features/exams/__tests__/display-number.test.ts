import { describe, expect, it } from "vitest";
import {
  DISPLAY_NUMBER_FORMAT,
  formatDisplayScore,
  roundForDisplay,
  roundScoreForDisplay,
  SCORE_DISPLAY_FORMAT,
} from "../display-number";

function formatterFor(locale: "vi-VN" | "en-US") {
  return {
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(locale, options).format(value),
  };
}

describe("display-number & score display (UNI-3077)", () => {
  it("formats scores up to 4 decimals without trailing zeros per locale", () => {
    const vi = formatterFor("vi-VN");
    const en = formatterFor("en-US");

    expect(SCORE_DISPLAY_FORMAT).toEqual({ maximumFractionDigits: 4 });
    expect(formatDisplayScore(vi, 7)).toBe("7");
    expect(formatDisplayScore(en, 7)).toBe("7");
    expect(formatDisplayScore(vi, 7.5)).toBe("7,5");
    expect(formatDisplayScore(en, 7.5)).toBe("7.5");
    expect(formatDisplayScore(vi, 0.125)).toBe("0,125");
    expect(formatDisplayScore(en, 0.125)).toBe("0.125");
    expect(formatDisplayScore(vi, 0.375)).toBe("0,375");
    expect(formatDisplayScore(vi, 7.375)).toBe("7,375");
    expect(formatDisplayScore(en, 7.375)).toBe("7.375");
    expect(formatDisplayScore(vi, 8 / 3)).toBe("2,6667");
    expect(formatDisplayScore(en, 8 / 3)).toBe("2.6667");
    expect(formatDisplayScore(vi, 100.00005)).toBe("100,0001");
    expect(formatDisplayScore(en, 100.00005)).toBe("100.0001");
    expect(formatDisplayScore(vi, -1.00005)).toBe("-1,0001");
    expect(formatDisplayScore(en, -1.00005)).toBe("-1.0001");
    expect(formatDisplayScore(vi, -0.00001)).toBe("0");
    expect(formatDisplayScore(vi, 1200)).toBe("1.200");
    expect(formatDisplayScore(en, 1200)).toBe("1,200");
  });

  it("keeps roundScoreForDisplay aligned with 4 decimals and leaves non-score DISPLAY_NUMBER_FORMAT at 2", () => {
    expect(roundScoreForDisplay(0.125)).toBe(0.125);
    expect(roundScoreForDisplay(8 / 3)).toBe(2.6667);
    expect(roundScoreForDisplay(-0.00001)).toBe(0);

    expect(DISPLAY_NUMBER_FORMAT).toEqual({ maximumFractionDigits: 2 });
    expect(roundForDisplay(7.125)).toBe(7.13);
  });
});
