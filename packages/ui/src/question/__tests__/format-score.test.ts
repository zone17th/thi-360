import { describe, expect, it } from "vitest";
import { formatScore, roundScoreValue } from "../helpers";

describe("formatScore (UNI-3077)", () => {
  it("keeps exact score up to 4 fractional digits without trailing zeros", () => {
    expect(formatScore(7, "vi")).toBe("7");
    expect(formatScore(7, "en")).toBe("7");
    expect(formatScore(7.5, "vi")).toBe("7,5");
    expect(formatScore(7.5, "en")).toBe("7.5");
    expect(formatScore(7.50, "vi")).toBe("7,5");
    expect(formatScore(0.125, "vi")).toBe("0,125");
    expect(formatScore(0.125, "en")).toBe("0.125");
    expect(formatScore(0.375, "vi")).toBe("0,375");
    expect(formatScore(0.625, "vi")).toBe("0,625");
    expect(formatScore(7.375, "vi")).toBe("7,375");
    expect(formatScore(7.375, "en")).toBe("7.375");
  });

  it("rounds half away from zero at 4th fractional digit, handles large/negative ties, and normalizes negative zero", () => {
    expect(formatScore(8 / 3, "vi")).toBe("2,6667");
    expect(formatScore(8 / 3, "en")).toBe("2.6667");
    expect(formatScore(100.00005, "vi")).toBe("100,0001");
    expect(formatScore(100.00005, "en")).toBe("100.0001");
    expect(formatScore(-1.00005, "vi")).toBe("-1,0001");
    expect(formatScore(-1.00005, "en")).toBe("-1.0001");
    expect(roundScoreValue(0.1 + 0.2)).toBe(0.3);
    expect(formatScore(0, "vi")).toBe("0");
    expect(formatScore(-0.00001, "vi")).toBe("0");
    expect(formatScore(-0.00001, "en")).toBe("0");
    expect(formatScore(1200, "vi")).toBe("1.200");
    expect(formatScore(1200, "en")).toBe("1,200");
  });
});
