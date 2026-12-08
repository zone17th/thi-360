-- UNI-1769 (UNI-3060): bỏ hai cột cờ khóa cứng số câu/dòng của mẫu (không còn được đọc ở backend hay frontend).
-- Cột omitted_locked giữ nguyên (ràng buộc chấm V1 cho nhóm tự luận đã lược).
ALTER TABLE exam.exam_template
    DROP COLUMN IF EXISTS fixed_counts,
    DROP COLUMN IF EXISTS fixed_block_counts;
