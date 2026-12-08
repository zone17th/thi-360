-- UNI-3077 (BA chốt 08/12): câu Đúng/Sai của SP2E Giáo dục kinh tế và pháp luật 2026 chấm theo bảng đếm ý đúng như THPTQG,
-- quy về 0,8 điểm/câu: 0 / 0,08 / 0,2 / 0,4 / 0,8 cho 0–4 ý đúng. Chỉ mẫu đổi; bài đã tạo không đổi (dữ liệu test).
UPDATE exam.exam_template
SET structure = jsonb_set(structure, '{parts,1,sections,0,blocks,0,expectedScoring}',
                          '{"trueFalseMethod":"COUNT_TABLE","trueFalseTable":[0.1,0.25,0.5,1]}'::jsonb)
WHERE code = 'SP2E_ECON_LAW_2026'
  AND structure #>> '{parts,1,sections,0,blocks,0,templateGroupCode}' = 'SP2E_ECON_LAW_TF';
