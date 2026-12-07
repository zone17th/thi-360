-- UNI-3061: lượt mới cố định quy tắc điểm của vị trí cho từng câu được giao và thiết lập làm tròn/band của biểu
-- điểm khi bắt đầu. NULL = lượt tạo trước biểu điểm: chấm theo điểm đã chép vào points_max như cũ.
ALTER TABLE attempt.attempt_item ADD COLUMN scoring_rule jsonb;
ALTER TABLE attempt.attempt ADD COLUMN scoring_settings jsonb;
