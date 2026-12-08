package vn.unicom.thi360.exam.domain.scoring;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.util.Objects;

/**
 * Phân số tối giản chính xác bằng {@link BigInteger} cho module {@code exam}: cộng tổng điểm phần/bài của ô
 * {@code PART_TOTAL} không bị lệch làm tròn (vd. 7 câu × 10/7 = 10 thay vì 9,999997).
 */
public record ExactFraction(BigInteger numerator, BigInteger denominator) {

    public static final ExactFraction ZERO = new ExactFraction(BigInteger.ZERO, BigInteger.ONE);
    public static final int MAX_DECIMALS = 10;

    public ExactFraction {
        Objects.requireNonNull(numerator, "numerator");
        Objects.requireNonNull(denominator, "denominator");
        if (denominator.signum() == 0) throw new ArithmeticException("Denominator cannot be zero");
        if (numerator.signum() == 0) {
            numerator = BigInteger.ZERO;
            denominator = BigInteger.ONE;
        } else {
            if (denominator.signum() < 0) {
                numerator = numerator.negate();
                denominator = denominator.negate();
            }
            BigInteger gcd = numerator.abs().gcd(denominator);
            if (!gcd.equals(BigInteger.ONE)) {
                numerator = numerator.divide(gcd);
                denominator = denominator.divide(gcd);
            }
        }
    }

    public static ExactFraction of(BigDecimal decimal) {
        if (decimal == null || decimal.signum() == 0) return ZERO;
        int scale = decimal.scale();
        BigInteger unscaled = decimal.unscaledValue();
        if (scale >= 0) return new ExactFraction(unscaled, BigInteger.TEN.pow(scale));
        return new ExactFraction(unscaled.multiply(BigInteger.TEN.pow(-scale)), BigInteger.ONE);
    }

    public static ExactFraction of(BigDecimal numerator, int divisor) {
        if (divisor <= 0) throw new IllegalArgumentException("divisor must be positive");
        if (numerator == null || numerator.signum() == 0) return ZERO;
        int scale = numerator.scale();
        BigInteger unscaled = numerator.unscaledValue();
        BigInteger div = BigInteger.valueOf(divisor);
        if (scale >= 0) return new ExactFraction(unscaled, BigInteger.TEN.pow(scale).multiply(div));
        return new ExactFraction(unscaled.multiply(BigInteger.TEN.pow(-scale)), div);
    }

    public ExactFraction add(ExactFraction other) {
        if (other == null || other.numerator.signum() == 0) return this;
        if (this.numerator.signum() == 0) return other;
        return new ExactFraction(
                this.numerator.multiply(other.denominator).add(other.numerator.multiply(this.denominator)),
                this.denominator.multiply(other.denominator));
    }

    public ExactFraction multiply(int factor) {
        if (factor == 0 || this.numerator.signum() == 0) return ZERO;
        return new ExactFraction(this.numerator.multiply(BigInteger.valueOf(factor)), this.denominator);
    }

    public BigDecimal toDecimal() {
        if (numerator.signum() == 0) return BigDecimal.ZERO;
        BigDecimal value;
        try {
            value = new BigDecimal(numerator).divide(new BigDecimal(denominator));
        } catch (ArithmeticException nonTerminating) {
            value = new BigDecimal(numerator).divide(new BigDecimal(denominator), MAX_DECIMALS, RoundingMode.HALF_UP);
        }
        BigDecimal stripped = value.stripTrailingZeros();
        return stripped.scale() < 0 ? stripped.setScale(0) : stripped;
    }
}
