package vn.unicom.thi360.exam.spi;

/**
 * Cách chấm của một quy tắc trong biểu điểm bài thi (UNI-3061, đặc tả "Thiết lập điểm theo cấu trúc bài thi").
 */
public enum ScoringMode {
    /** Đúng trọn câu: đúng hết mọi ý/vị trí được {@code points}; sai được {@code wrongPoints}, bỏ trống {@code blankPoints}. */
    WHOLE_ITEM,
    /** Cộng từng ý / mục ghép / ô điền: mỗi ý đúng được {@code unitPoints}, hoặc {@code points} chia đều cho số ý. */
    PER_UNIT,
    /** Bảng mức theo số ý đúng: {@code levels[k]} là điểm khi đúng {@code k} ý (từ 0 đến đủ số ý). */
    COUNT_TABLE,
    /** Nhiều đáp án: đủ tập đúng được {@code points}; các mức một phần khai báo riêng trong {@code multiAnswer}. */
    MULTI_ANSWER,
    /** Chấm tay (tự luận): điểm tối đa {@code points}; ngoài phạm vi chấm tự động. */
    MANUAL,
    /**
     * Chỉ dùng cho bài đã chuyển đổi khi chưa có số liệu để tái tạo quy tắc: lấy điểm của chính phiên bản câu được
     * giao (cách chấm trước UNI-3061). Dòng mang trạng thái "Cần xác nhận biểu điểm".
     */
    QUESTION_POINTS
}
