-- UNI-3060 (uniworkos 1759, 1761): dòng của mẫu dạng danh sách dòng ở SP2E, SPT, THPTQG, H-SCA không gắn sẵn điều kiện.
-- Bỏ nhãn của dòng (tagCodes) và nhãn của từng chùm (slots[].tagCodes); chùm chỉ còn số thứ tự thì bỏ cả mục, dòng không còn
-- chùm nào có điều kiện thì bỏ khóa slots. Giữ nguyên số câu, dạng, hình dạng câu, điểm mỗi câu, cách chấm, điều kiện vị trí.
-- Toán của SP2E, SPT là ma trận (không phải danh sách dòng) nên giữ nguyên. Bài đã tạo không đổi: chỉ mẫu đổi.

CREATE FUNCTION pg_temp.uni3060_block(block jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    WITH slots AS (
        SELECT jsonb_agg(slot.value - 'tagCodes' ORDER BY slot.ordinality) AS kept
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(block->'slots') = 'array' THEN block->'slots' ELSE '[]'::jsonb END)
             WITH ORDINALITY AS slot(value, ordinality)
        WHERE EXISTS (SELECT 1 FROM jsonb_object_keys(slot.value - 'tagCodes' - 'index') AS k(key)
                      WHERE NOT (k.key = 'knowledgeScope' AND coalesce(jsonb_array_length(slot.value->'knowledgeScope'->'nodeIds'), 0) = 0))
    )
    SELECT CASE
               WHEN jsonb_typeof(block->'slots') <> 'array' THEN base
               WHEN slots.kept IS NULL THEN base - 'slots'
               ELSE jsonb_set(base, '{slots}', slots.kept)
           END
    FROM slots,
         LATERAL (SELECT CASE WHEN block ? 'tagCodes' THEN jsonb_set(block, '{tagCodes}', '[]'::jsonb) ELSE block END AS base) b
$$;

CREATE FUNCTION pg_temp.uni3060_sections(kind text, sections jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(jsonb_agg(
               CASE WHEN kind IN ('SP2E', 'SPT') AND section.value->>'subjectCode' = 'TOAN' THEN section.value
                    WHEN jsonb_typeof(section.value->'blocks') <> 'array' THEN section.value
                    ELSE jsonb_set(section.value, '{blocks}', (
                        SELECT coalesce(jsonb_agg(pg_temp.uni3060_block(block.value) ORDER BY block.ordinality), '[]'::jsonb)
                        FROM jsonb_array_elements(section.value->'blocks') WITH ORDINALITY AS block(value, ordinality)))
               END ORDER BY section.ordinality), '[]'::jsonb)
    FROM jsonb_array_elements(sections) WITH ORDINALITY AS section(value, ordinality)
$$;

CREATE FUNCTION pg_temp.uni3060_part(kind text, part jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT with_options
    FROM (SELECT CASE WHEN jsonb_typeof(part->'sections') = 'array'
                      THEN jsonb_set(part, '{sections}', pg_temp.uni3060_sections(kind, part->'sections')) ELSE part END AS p1) a,
         LATERAL (SELECT CASE WHEN jsonb_typeof(p1->'subjectPool') = 'array'
                      THEN jsonb_set(p1, '{subjectPool}', pg_temp.uni3060_sections(kind, p1->'subjectPool')) ELSE p1 END AS p2) b,
         LATERAL (SELECT CASE WHEN jsonb_typeof(p2->'options') = 'array' AND jsonb_array_length(p2->'options') > 0
                      THEN jsonb_set(p2, '{options}', (
                          SELECT jsonb_agg(CASE WHEN jsonb_typeof(option.value->'sections') = 'array'
                                               THEN jsonb_set(option.value, '{sections}', pg_temp.uni3060_sections(kind, option.value->'sections'))
                                               ELSE option.value END ORDER BY option.ordinality)
                          FROM jsonb_array_elements(p2->'options') WITH ORDINALITY AS option(value, ordinality)))
                      ELSE p2 END AS with_options) c
$$;

UPDATE exam.exam_template t
SET structure = jsonb_set(t.structure, '{parts}', (
        SELECT jsonb_agg(pg_temp.uni3060_part(t.kind_code, part.value) ORDER BY part.ordinality)
        FROM jsonb_array_elements(t.structure->'parts') WITH ORDINALITY AS part(value, ordinality)))
WHERE t.kind_code IN ('SP2E', 'SPT', 'THPTQG', 'HSCA')
  AND jsonb_typeof(t.structure->'parts') = 'array'
  AND jsonb_array_length(t.structure->'parts') > 0;

DROP FUNCTION pg_temp.uni3060_part(text, jsonb);
DROP FUNCTION pg_temp.uni3060_sections(text, jsonb);
DROP FUNCTION pg_temp.uni3060_block(jsonb);
