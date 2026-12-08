package vn.unicom.thi360.exam.spi;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Thiết lập điểm cấp bài của biểu điểm: band theo điểm (UNI-3061). Điểm cuối không làm tròn (BA chốt 08/12, UNI-3077):
 * điểm thành phần được cộng chính xác, band lấy trên đúng điểm đó. Dữ liệu cũ còn {@code scale}, {@code roundingMode},
 * {@code bandBasis} vẫn đọc được; các trường đó bị bỏ qua.
 *
 * @param bands các band theo điểm; rỗng khi bài không dùng band
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonIgnoreProperties(ignoreUnknown = true)
public record ScoringSettings(List<Band> bands) {

    @JsonCreator(mode = JsonCreator.Mode.PROPERTIES)
    public ScoringSettings {
        bands = bands == null ? List.of() : Collections.unmodifiableList(new ArrayList<>(bands));
    }

    /** Một band: điểm thuộc {@code [from, to]} nhận nhãn {@code label}; mốc biên chỉ thuộc một band. */
    @Schema(name = "ScoringBand")
    public record Band(BigDecimal from, BigDecimal to, String label) {
    }

    public static ScoringSettings defaults() {
        return new ScoringSettings(List.of());
    }

    /** Nhãn band của điểm; {@code null} khi không thuộc band nào. */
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
