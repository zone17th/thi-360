package vn.unicom.thi360.exam.domain.scoring;

/** Nhãn nguồn của một dòng điểm, giữ ở xem trước và kết quả (UNI-3061). */
public enum ScoringBasis {
    /** "Theo tài liệu": giá trị lấy từ biểu điểm chính thức của mẫu. */
    DOCUMENTED,
    /** "Quy ước luyện tập": quy ước đã chấp nhận cho bài luyện; được công bố nhưng giữ nhãn. */
    PRACTICE,
    /** "Chưa đủ quy tắc": tài liệu chưa quy định đủ; chặn công bố điểm tới khi được bổ sung và xác nhận. */
    INCOMPLETE,
    /**
     * "Cần xác nhận biểu điểm": điểm chuyển từ dữ liệu cũ (điểm mỗi câu). Vẫn chấm như trước nên không chặn công bố;
     * nhãn giữ tới khi người soạn xác nhận hoặc sửa dòng.
     */
    NEEDS_CONFIRMATION;

    public boolean blocksPublish() {
        return this == INCOMPLETE;
    }
}
