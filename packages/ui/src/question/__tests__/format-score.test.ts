import { describe, expect, it } from "vitest";
import { formatScore } from "../helpers";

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
    expect(formatScore(7.375, "vi")).toBe("7,375");
    expect(formatScore(7.375, "en")).toBe("7.375");
  });

  it("rounds repeating fractions at the 4th fractional digit and normalizes negative zero", () => {
    expect(formatScore(8 / 3, "vi")).toBe("2,6667");
    expect(formatScore(8 / 3, "en")).toBe("2.6667");
    expect(formatScore(0, "vi")).toBe("0");
    expect(formatScore(-0.00001, "vi")).toBe("0");
    expect(formatScore(-0.00001, "en")).toBe("0");
    expect(formatScore(1200, "vi")).toBe("1.200");
    expect(formatScore(1200, "en")).toBe("1,200");
  });
});
