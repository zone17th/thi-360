-- UNI-1785: Lưu tham chiếu bộ đề (tùy chọn) trên từng dòng giao bài thi cho lớp.
-- Khi giao bộ đề cho lớp, mỗi bài thi thành phần trong bộ tạo một dòng class_exam_assignment
-- gắn (bundle_id, bundle_code, bundle_name) để theo dõi nguồn gốc mà không đổi mô hình quyền.

ALTER TABLE commerce.class_exam_assignment
    ADD COLUMN bundle_id uuid REFERENCES commerce.bundle (id),
    ADD COLUMN bundle_code text,
    ADD COLUMN bundle_name text,
    ADD CONSTRAINT ck_class_exam_assignment_bundle_fields CHECK (
        (bundle_id IS NULL AND bundle_code IS NULL AND bundle_name IS NULL)
        OR (bundle_id IS NOT NULL AND bundle_code IS NOT NULL AND bundle_name IS NOT NULL));

CREATE INDEX idx_class_exam_assignment_class_bundle
    ON commerce.class_exam_assignment (class_id, bundle_id)
    WHERE bundle_id IS NOT NULL;
