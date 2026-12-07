-- UNI-3061: biểu điểm của bài thi. Mỗi bản nháp có một biểu điểm riêng; phiên bản công bố giữ bản chụp của nó trong
-- exam_version.config->'scoring'. Điểm không còn nằm trong ngân hàng câu hỏi.
CREATE TABLE exam.exam_scoring (
    exam_id uuid PRIMARY KEY REFERENCES exam.exam (id) ON DELETE CASCADE,
    sheet jsonb NOT NULL,
    revision bigint NOT NULL DEFAULT 0,
    updated_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now()
);
