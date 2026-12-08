-- UNI-1760 + UNI-1761: các môn tự nhiên/xã hội/kỹ thuật/Tin học của SP2E, SPT, THPTQG, H-SCA dùng biểu mẫu ma trận
-- như HSA (Văn, Anh giữ danh sách dòng như HSA).
-- 1) Bỏ tagCodes còn sót trên nhóm câu của môn ma trận (SP2E Toán 2026 Phần II TOAN_DU_LIEU_TONG_HOP,
--    SP2E Địa lí 2026 DIA_CAU_KY_NANG) để mở đúng MT (không đụng các khóa null/[] sẵn có ở mẫu khác).
-- 2) Bỏ section.matrix rỗng (byGrade/byDifficulty/cells đều rỗng, mức REFERENCE cũ) ở các môn ma trận SP2E/SPT
--    (Sử, Địa, KT&PL) để mặc định sạch với mức Bắt buộc như HSA.
-- 3) Với các mẫu H-SCA *_SAMPLE (Toán, Lý, Hóa, Sinh): gộp ma trận độ khó cấp dòng lên cấp mục (section.matrix,
--    giữ nguyên mức REFERENCE như trước migration, không tạo khóa mới) và bỏ block.matrix để mở được trong biểu mẫu ma trận.
-- Không đổi số câu, dạng câu, điểm từng phần hay bài nháp đã tạo (bài nháp cũ tự lùi về thiết lập đầy đủ qua fitsForm).

CREATE FUNCTION pg_temp.uni1760_matrix_section(section jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    WITH blocks AS (
        SELECT block.value, block.ordinality
        FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(section->'blocks') = 'array' THEN section->'blocks' ELSE '[]'::jsonb END
        ) WITH ORDINALITY AS block(value, ordinality)
    ),
    block_diffs AS (
        SELECT d.value->>'code' AS code,
               sum((d.value->>'value')::int) AS total,
               min(d.ordinality) AS first_ord
        FROM blocks b,
             jsonb_array_elements(
                 CASE WHEN jsonb_typeof(b.value->'matrix'->'byDifficulty') = 'array'
                      THEN b.value->'matrix'->'byDifficulty' ELSE '[]'::jsonb END
             ) WITH ORDINALITY AS d(value, ordinality)
        GROUP BY d.value->>'code'
    ),
    aggregated AS (
        SELECT jsonb_agg(jsonb_build_object('code', code, 'value', total) ORDER BY first_ord, code) AS items
        FROM block_diffs
    ),
    cleaned_blocks AS (
        SELECT coalesce(
                   jsonb_agg(
                       (CASE
                            WHEN jsonb_typeof(b.value->'matrix') = 'object' THEN b.value - 'matrix'
                            ELSE b.value
                        END) - CASE
                            WHEN jsonb_typeof(b.value->'tagCodes') = 'array'
                             AND jsonb_array_length(b.value->'tagCodes') > 0 THEN 'tagCodes'
                            ELSE ''
                        END
                       ORDER BY b.ordinality
                   ),
                   '[]'::jsonb
               ) AS items
        FROM blocks b
    ),
    empty_section_matrix AS (
        SELECT (section ? 'matrix')
           AND jsonb_typeof(section->'matrix') = 'object'
           AND coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(section->'matrix'->'byGrade') = 'array' THEN section->'matrix'->'byGrade' END), 0) = 0
           AND coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(section->'matrix'->'byDifficulty') = 'array' THEN section->'matrix'->'byDifficulty' END), 0) = 0
           AND coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(section->'matrix'->'cells') = 'array' THEN section->'matrix'->'cells' END), 0) = 0
           AS is_empty
    )
    SELECT CASE
               WHEN section->>'subjectCode' IS NULL
                 OR section->>'subjectCode' IN ('VAN', 'ANH')
                 OR jsonb_typeof(section->'blocks') <> 'array' THEN section
               WHEN aggregated.items IS NOT NULL THEN
                   jsonb_set(
                       jsonb_set(section, '{blocks}', cleaned_blocks.items),
                       '{matrix}',
                       jsonb_build_object(
                           'mode', 'SEPARATE',
                           'unit', 'COUNT',
                           'basis', 'QUESTION',
                           'gradeEnforcement', 'REFERENCE',
                           'difficultyEnforcement', 'REFERENCE',
                           'byGrade', '[]'::jsonb,
                           'byDifficulty', aggregated.items
                       )
                   )
               WHEN empty_section_matrix.is_empty THEN
                   jsonb_set(section - 'matrix', '{blocks}', cleaned_blocks.items)
               ELSE
                   jsonb_set(section, '{blocks}', cleaned_blocks.items)
           END
    FROM aggregated, cleaned_blocks, empty_section_matrix
$$;

CREATE FUNCTION pg_temp.uni1760_sections(sections jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(
        jsonb_agg(pg_temp.uni1760_matrix_section(section.value) ORDER BY section.ordinality),
        '[]'::jsonb
    )
    FROM jsonb_array_elements(sections) WITH ORDINALITY AS section(value, ordinality)
$$;

CREATE FUNCTION pg_temp.uni1760_part(part jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT with_options
    FROM (SELECT CASE WHEN jsonb_typeof(part->'sections') = 'array'
                      THEN jsonb_set(part, '{sections}', pg_temp.uni1760_sections(part->'sections')) ELSE part END AS p1) a,
         LATERAL (SELECT CASE WHEN jsonb_typeof(p1->'subjectPool') = 'array'
                      THEN jsonb_set(p1, '{subjectPool}', pg_temp.uni1760_sections(p1->'subjectPool')) ELSE p1 END AS p2) b,
         LATERAL (SELECT CASE WHEN jsonb_typeof(p2->'options') = 'array' AND jsonb_array_length(p2->'options') > 0
                      THEN jsonb_set(p2, '{options}', (
                          SELECT jsonb_agg(CASE WHEN jsonb_typeof(option.value->'sections') = 'array'
                                               THEN jsonb_set(option.value, '{sections}', pg_temp.uni1760_sections(option.value->'sections'))
                                               ELSE option.value END ORDER BY option.ordinality)
                          FROM jsonb_array_elements(p2->'options') WITH ORDINALITY AS option(value, ordinality)))
                      ELSE p2 END AS with_options) c
$$;

UPDATE exam.exam_template t
SET structure = jsonb_set(
    t.structure,
    '{parts}',
    (SELECT jsonb_agg(pg_temp.uni1760_part(part.value) ORDER BY part.ordinality)
     FROM jsonb_array_elements(t.structure->'parts') WITH ORDINALITY AS part(value, ordinality))
)
WHERE t.kind_code IN ('SP2E', 'SPT', 'THPTQG', 'HSCA')
  AND t.build_mode = 'STANDARD'
  AND jsonb_typeof(t.structure->'parts') = 'array'
  AND jsonb_array_length(t.structure->'parts') > 0;

DROP FUNCTION pg_temp.uni1760_part(jsonb);
DROP FUNCTION pg_temp.uni1760_sections(jsonb);
DROP FUNCTION pg_temp.uni1760_matrix_section(jsonb);
