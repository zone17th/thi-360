-- UNI-1759 (redo 08/12): mọi mẫu đề của cấu trúc dạng sửa từng dòng (ROWS) trên tất cả kỳ thi không gắn sẵn điều kiện
-- mặc định trên dòng (tagCodes, matrix, knowledgeScope, topicQuotas, slots[].tagCodes / slots[].knowledgeScope).
-- Giữ nguyên số câu, dạng câu, hình dạng câu, điểm mỗi câu, cách chấm, điều kiện vị trí định dạng câu con (V-SAT Tiếng Anh),
-- và giữ nguyên phân bố cấp môn / cấp bài thi (section.matrix, examQuotas).
-- Môn dạng ma trận (HSA/QDA/BCA Khoa học-Toán-Sử-Địa, V-ACT 4 môn, SP2E/SPT Toán) và TSA (lane 1764) giữ nguyên.

CREATE FUNCTION pg_temp.uni1759_is_row_section(kind text, section jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
               WHEN kind IN ('HSA', 'QDA', 'BCA') THEN section->>'subjectCode' IN ('VAN', 'ANH')
               WHEN kind IN ('SP2E', 'SPT') THEN section->>'subjectCode' IS DISTINCT FROM 'TOAN'
               WHEN kind IN ('THPTQG', 'HSCA', 'VSAT') THEN true
               ELSE false
           END
$$;

CREATE FUNCTION pg_temp.uni1759_clean_block(block jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    WITH slots AS (
        SELECT jsonb_agg(slot.value - 'tagCodes' - 'knowledgeScope' ORDER BY slot.ordinality) AS kept
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(block->'slots') = 'array' THEN block->'slots' ELSE '[]'::jsonb END)
             WITH ORDINALITY AS slot(value, ordinality)
        WHERE EXISTS (SELECT 1 FROM jsonb_object_keys(slot.value - 'tagCodes' - 'knowledgeScope' - 'index') AS k(key))
    )
    SELECT CASE
               WHEN jsonb_typeof(block->'slots') <> 'array' THEN base
               WHEN slots.kept IS NULL THEN base - 'slots'
               ELSE jsonb_set(base, '{slots}', slots.kept)
           END
    FROM slots,
         LATERAL (
             SELECT (CASE WHEN block ? 'tagCodes' THEN jsonb_set(block, '{tagCodes}', '[]'::jsonb) ELSE block END)
                    - 'matrix' - 'knowledgeScope' - 'topicQuotas' AS base
         ) b
$$;

CREATE FUNCTION pg_temp.uni1759_clean_sections(kind text, sections jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(jsonb_agg(
               CASE WHEN NOT pg_temp.uni1759_is_row_section(kind, section.value) THEN section.value
                    WHEN jsonb_typeof(section.value->'blocks') <> 'array' THEN section.value
                    ELSE jsonb_set(section.value, '{blocks}', (
                        SELECT coalesce(jsonb_agg(pg_temp.uni1759_clean_block(block.value) ORDER BY block.ordinality), '[]'::jsonb)
                        FROM jsonb_array_elements(section.value->'blocks') WITH ORDINALITY AS block(value, ordinality)))
               END ORDER BY section.ordinality), '[]'::jsonb)
    FROM jsonb_array_elements(sections) WITH ORDINALITY AS section(value, ordinality)
$$;

CREATE FUNCTION pg_temp.uni1759_clean_part(kind text, part jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT with_options
    FROM (SELECT CASE WHEN jsonb_typeof(part->'sections') = 'array'
                      THEN jsonb_set(part, '{sections}', pg_temp.uni1759_clean_sections(kind, part->'sections')) ELSE part END AS p1) a,
         LATERAL (SELECT CASE WHEN jsonb_typeof(p1->'subjectPool') = 'array'
                      THEN jsonb_set(p1, '{subjectPool}', pg_temp.uni1759_clean_sections(kind, p1->'subjectPool')) ELSE p1 END AS p2) b,
         LATERAL (SELECT CASE WHEN jsonb_typeof(p2->'options') = 'array' AND jsonb_array_length(p2->'options') > 0
                      THEN jsonb_set(p2, '{options}', (
                          SELECT jsonb_agg(CASE WHEN jsonb_typeof(option.value->'sections') = 'array'
                                               THEN jsonb_set(option.value, '{sections}', pg_temp.uni1759_clean_sections(kind, option.value->'sections'))
                                               ELSE option.value END ORDER BY option.ordinality)
                          FROM jsonb_array_elements(p2->'options') WITH ORDINALITY AS option(value, ordinality)))
                      ELSE p2 END AS with_options) c
$$;

UPDATE exam.exam_template t
SET structure = jsonb_set(t.structure, '{parts}', (
        SELECT jsonb_agg(pg_temp.uni1759_clean_part(t.kind_code, part.value) ORDER BY part.ordinality)
        FROM jsonb_array_elements(t.structure->'parts') WITH ORDINALITY AS part(value, ordinality)))
WHERE t.kind_code IN ('HSA', 'QDA', 'BCA', 'SP2E', 'SPT', 'THPTQG', 'HSCA', 'VSAT')
  AND t.build_mode = 'STANDARD'
  AND jsonb_typeof(t.structure->'parts') = 'array'
  AND jsonb_array_length(t.structure->'parts') > 0;

DROP FUNCTION pg_temp.uni1759_clean_part(text, jsonb);
DROP FUNCTION pg_temp.uni1759_clean_sections(text, jsonb);
DROP FUNCTION pg_temp.uni1759_clean_block(jsonb);
DROP FUNCTION pg_temp.uni1759_is_row_section(text, jsonb);
