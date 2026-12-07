-- UNI-3060 (uniworkos 1745): một bài Theo phần chọn được một hoặc nhiều phần.
-- part_codes giữ các phần đã chọn theo thứ tự cấu trúc. part_code ở lại làm phần đầu tiên cho các nơi đọc
-- một mã (bản chụp phiên bản cũ, lượt thi, bộ đề); dòng chỉ ghi part_code (dữ liệu cũ) đọc như một phần.
ALTER TABLE exam.exam
    ADD COLUMN part_codes text[] NOT NULL DEFAULT '{}';

UPDATE exam.exam
SET part_codes = ARRAY[part_code]
WHERE part_code IS NOT NULL;

ALTER TABLE exam.exam DROP CONSTRAINT chk_exam_scope_fields;

ALTER TABLE exam.exam ADD CONSTRAINT chk_exam_scope_fields CHECK (
    (scope = 'FULL' AND part_code IS NULL AND cardinality(part_codes) = 0 AND subject_item_id IS NULL)
    OR (scope = 'PART' AND part_code IS NOT NULL
        AND (cardinality(part_codes) = 0 OR part_codes[1] = part_code))
    OR (scope = 'SUBJECT' AND subject_item_id IS NOT NULL)
);

ALTER TABLE exam.exam ADD CONSTRAINT chk_exam_part_codes_no_null CHECK (array_position(part_codes, NULL) IS NULL);
