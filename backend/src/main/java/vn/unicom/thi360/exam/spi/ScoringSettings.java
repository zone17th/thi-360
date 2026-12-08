package vn.unicom.thi360.exam.spi;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Thiết lập điểm cấp bài của biểu điểm: làm tròn điểm cuối và band. Điểm thành phần được cộng chính xác, chỉ làm
 * tròn một lần ở {@code scale} chữ số lẻ theo {@code roundingMode} (UNI-3061).
 *
 * @param scale        số chữ số lẻ của điểm cuối (0..4)
 * @param roundingMode {@code HALF_UP}, {@code HALF_EVEN} hoặc {@code DOWN}
 * @param bands        các band theo điểm; rỗng khi bài không dùng band
 * @param bandBasis    {@code RAW} (band lấy trên điểm trước làm tròn) hoặc {@code ROUNDED}
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScoringSettings(Integer scale, String roundingMode, List<Band> bands, String bandBasis) {

    public static final int DEFAULT_SCALE = 2;
    public static final List<String> ROUNDING_MODES = List.of("HALF_UP", "HALF_EVEN", "DOWN");

    public ScoringSettings {
        bands = bands == null ? List.of() : Collections.unmodifiableList(new ArrayList<>(bands));
    }

    /** Một band: điểm thuộc {@code [from, to]} nhận nhãn {@code label}; mốc biên chỉ thuộc một band. */
    @Schema(name = "ScoringBand")
    public record Band(BigDecimal from, BigDecimal to, String label) {
    }

    public static ScoringSettings defaults() {
        return new ScoringSettings(DEFAULT_SCALE, "HALF_UP", List.of(), "RAW");
    }

    public int effectiveScale() {
        return scale == null ? DEFAULT_SCALE : Math.max(0, Math.min(4, scale));
    }

    public RoundingMode effectiveRoundingMode() {
        if (roundingMode == null) return RoundingMode.HALF_UP;
        return switch (roundingMode) {
            case "HALF_EVEN" -> RoundingMode.HALF_EVEN;
            case "DOWN" -> RoundingMode.DOWN;
            default -> RoundingMode.HALF_UP;
        };
    }

    /** Làm tròn một điểm theo thiết lập; {@code null} giữ nguyên. */
    public BigDecimal round(BigDecimal value) {
        return value == null ? null : value.setScale(effectiveScale(), effectiveRoundingMode());
    }

    /** Nhãn band của điểm (đã chọn đúng cơ sở RAW/ROUNDED bởi người gọi); {@code null} khi không thuộc band nào. */
    public String bandOf(BigDecimal score) {
        if (score == null) return null;
        for (Band band : bands) {
            if (band.from() != null && band.to() != null
                    && score.compareTo(band.from()) >= 0 && score.compareTo(band.to()) <= 0) {
                return band.label();
            }
        }
        return null;
    }
}
