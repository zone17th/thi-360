package vn.unicom.thi360.exam.domain.scoring;

import com.fasterxml.jackson.annotation.JsonAlias;

/**
 * Trạng thái dữ liệu của quy tắc chấm điểm (UNI-1744 v2, 3 mức):
 * Chính thức, Quy ước (tạm tính, dùng cho đề luyện), hoặc Chưa xác định.
 */
public enum ScoringStatus {
    /** Chính thức: quy tắc đã công bố theo tài liệu chính thức. */
    @JsonAlias("DOCUMENTED")
    OFFICIAL,
    /** Quy ước: quy tắc tạm tính dùng cho đề luyện; vẫn lưu và công bố được, ghi nhận ở kiểm tra và bước 4. */
    @JsonAlias({"PRACTICE", "NEEDS_CONFIRMATION"})
    CONVENTION,
    /** Chưa xác định: chưa có quy tắc chính thức/tạm tính đầy đủ; lưu được nháp, ghi nhận ở kiểm tra và bước 4. */
    @JsonAlias("INCOMPLETE")
    UNDEFINED;

    public boolean blocksPublish() {
        return this == UNDEFINED;
    }

    /** Mức kém chắc chắn hơn giữa hai trạng thái (Chưa xác định > Quy ước > Chính thức) để hiển thị tổng bộ quy tắc. */
    public static ScoringStatus worst(ScoringStatus a, ScoringStatus b) {
        if (a == null) return b;
        if (b == null) return a;
        if (a == UNDEFINED || b == UNDEFINED) return UNDEFINED;
        if (a == CONVENTION || b == CONVENTION) return CONVENTION;
        return OFFICIAL;
    }
}
