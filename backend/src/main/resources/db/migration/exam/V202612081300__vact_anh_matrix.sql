-- UNI-1766: V-ACT Tiếng Anh dùng biểu mẫu ma trận như Tiếng Việt, Toán và Tư duy khoa học, không khai khối lớp.
-- Chuyển ma trận độ khó đối chiếu từ từng dòng lên cấp môn (NB 6, TH 16, VD 8; tổng 30 câu, byGrade rỗng)
-- và bỏ điều kiện dòng mặc định (matrix, tagCodes) trên các dòng của môn ANH trong mẫu V-ACT chuẩn.
-- Bài nháp đã tạo không đổi: mở thiết lập đầy đủ nếu còn điều kiện cấp dòng.

CREATE FUNCTION pg_temp.uni1766_vact_anh_section(section jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
               WHEN section->>'subjectCode' IS DISTINCT FROM 'ANH' OR jsonb_typeof(section->'blocks') <> 'array' THEN section
               ELSE jsonb_set(
                   jsonb_set(
                       section,
                       '{blocks}',
                       (SELECT coalesce(jsonb_agg((block.value - 'matrix' - 'tagCodes') ORDER BY block.ordinality), '[]'::jsonb)
                        FROM jsonb_array_elements(section->'blocks') WITH ORDINALITY AS block(value, ordinality))
                   ),
                   '{matrix}',
                   '{"mode":"SEPARATE","unit":"COUNT","basis":"QUESTION","gradeEnforcement":"REFERENCE","difficultyEnforcement":"REFERENCE","byGrade":[],"byDifficulty":[{"code":"NB","value":6},{"code":"TH","value":16},{"code":"VD","value":8}]}'::jsonb
               )
           END
$$;

UPDATE exam.exam_template t
SET structure = jsonb_set(
    t.structure,
    '{parts}',
    (SELECT jsonb_agg(
                CASE
                    WHEN jsonb_typeof(part.value->'sections') <> 'array' THEN part.value
                    ELSE jsonb_set(
                        part.value,
                        '{sections}',
                        (SELECT coalesce(jsonb_agg(pg_temp.uni1766_vact_anh_section(section.value) ORDER BY section.ordinality), '[]'::jsonb)
                         FROM jsonb_array_elements(part.value->'sections') WITH ORDINALITY AS section(value, ordinality))
                    )
                END ORDER BY part.ordinality)
     FROM jsonb_array_elements(t.structure->'parts') WITH ORDINALITY AS part(value, ordinality))
)
WHERE t.kind_code = 'VACT'
  AND t.build_mode = 'STANDARD'
  AND jsonb_typeof(t.structure->'parts') = 'array'
  AND jsonb_array_length(t.structure->'parts') > 0;

DROP FUNCTION pg_temp.uni1766_vact_anh_section(jsonb);
