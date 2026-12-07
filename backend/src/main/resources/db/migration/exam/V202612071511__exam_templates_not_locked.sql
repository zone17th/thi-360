-- uniworkos 1765 và 1769 (UNI-1732, UNI-3060): mẫu cấu trúc chỉ là giá trị mặc định để tham khảo, cho mọi kỳ thi. Người
-- soạn sửa được số câu của phần, mục và các dòng như bài Theo phần, kể cả bài Toàn bài và bài Theo môn tạo từ mẫu.
-- Hai cờ khóa cứng của mẫu tắt hết:
--   fixed_counts       (VACT_FULL): khóa số câu từng phần, mục; Kiểm tra báo STRUCTURE_COUNT_LOCKED.
--   fixed_block_counts (H-SCA, V-SAT Theo môn): khóa số câu từng dòng; Kiểm tra báo BLOCK_COUNT_LOCKED.
-- Bài đã tạo từ các mẫu này cũng hết khóa vì khóa đọc từ cờ của mẫu nguồn gốc. Cơ chế khóa vẫn còn cho mẫu nào bật lại cờ.
-- omitted_locked giữ nguyên: phần viết đã lược (H-SCA, V-SAT Ngữ văn) chưa chấm được ở V1, không phải khóa số câu.
UPDATE exam.exam_template SET fixed_counts = false, fixed_block_counts = false
WHERE fixed_counts OR fixed_block_counts;
