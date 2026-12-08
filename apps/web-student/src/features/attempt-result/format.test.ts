import { describe, expect, it } from "vitest";
import { formatScoreValue } from "./format";

describe("formatScoreValue (UNI-3077)", () => {
  it("keeps exact score up to 4 fractional digits without trailing zeros", () => {
    expect(formatScoreValue(7, "vi")).toBe("7");
    expect(formatScoreValue(7, "en")).toBe("7");
    expect(formatScoreValue(7.5, "vi")).toBe("7,5");
    expect(formatScoreValue(7.5, "en")).toBe("7.5");
    expect(formatScoreValue(7.50, "vi")).toBe("7,5");
    expect(formatScoreValue(0.125, "vi")).toBe("0,125");
    expect(formatScoreValue(0.125, "en")).toBe("0.125");
    expect(formatScoreValue(0.375, "vi")).toBe("0,375");
    expect(formatScoreValue(0.625, "vi")).toBe("0,625");
    expect(formatScoreValue(7.375, "vi")).toBe("7,375");
    expect(formatScoreValue(7.375, "en")).toBe("7.375");
  });

  it("rounds repeating fractions at 4th fractional digit and preserves locale separators", () => {
    expect(formatScoreValue(8 / 3, "vi")).toBe("2,6667");
    expect(formatScoreValue(8 / 3, "en")).toBe("2.6667");
    expect(formatScoreValue(100.00005, "vi")).toBe("100,0001");
    expect(formatScoreValue(-1.00005, "en")).toBe("-1.0001");
    expect(formatScoreValue(0, "vi")).toBe("0");
    expect(formatScoreValue(-0.00001, "vi")).toBe("0");
    expect(formatScoreValue(-0.00001, "en")).toBe("0");
    expect(formatScoreValue(1200, "vi")).toBe("1.200");
    expect(formatScoreValue(1200, "en")).toBe("1,200");
  });
});
