-- UNI-3066 (quyết định 2026-12-07, thay AD-35): gộp bốn cặp môn trùng nghĩa vào mã mới.
--   TIN -> INFORMATICS, GDKTPL -> ECON_LAW, CNCN -> TECH_INDUSTRY, CNNN -> TECH_AGRICULTURE
--
-- Mọi tham chiếu tới môn cũ chuyển sang môn mới, rồi xóa môn cũ khỏi danh mục:
--   catalog.catalog_item_ref (cả hai chiều, gồm gốc cây KNOWLEDGE/MAPID gắn môn), catalog.combination_subject
--   (tổ hợp có cả hai mã thì bỏ dòng mã cũ và đánh lại position), exam.exam, exam.exam_block_ref,
--   exam.exam_template.subject_code, questionbank.question, questionbank.question_source_revision (gộp revision),
--   attempt.attempt, attempt.attempt_item, commerce.storefront_product (scope_item_id, subject_item_ids bỏ trùng),
--   và mọi cột jsonb của các schema nghiệp vụ (cấu trúc đề, phiên bản, mẫu, kết quả kiểm tra, ảnh chụp câu hỏi,
--   thẻ cửa hàng, gói, bài làm...): chuỗi bằng id cũ đổi sang id mới ở mọi chỗ; chuỗi bằng mã cũ đổi sang mã mới
--   khi nằm dưới một khóa có chữ "subject" (subjectCode, subjects, subjectPool...). Mảng chuỗi bỏ phần tử trùng sinh
--   ra do gộp; object có cả khóa cũ và khóa mới thì giữ khóa mới. Không đụng audit, shared, identity (lịch sử, hàng đợi).
--
-- Khớp môn theo mã trong nhóm SUBJECT, không thấy thì theo id chuẩn của V202611191822 (mã đã bị đổi tên).
-- Không còn môn cũ nào thì không làm gì: chạy lại an toàn. Không thấy môn mới thì môn cũ đầu tiên nhận mã mới (giữ id).
-- Xóa môn cũ và sửa ref tăng catalog.catalog_revision (trigger), nên cache theo revision và kết quả kiểm tra đề tự
-- hết hạn; cache Redis của danh mục đổi namespace trong CatalogCacheService.
CREATE OR REPLACE FUNCTION pg_temp.thi360_merge_subject_json(doc jsonb, in_subject boolean, ids jsonb, codes jsonb, targets jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $fn$
DECLARE
    k text;
    v jsonb;
    nk text;
    s text;
    e jsonb;
    ne jsonb;
    result jsonb;
BEGIN
    CASE jsonb_typeof(doc)
        WHEN 'string' THEN
            s := doc #>> '{}';
            IF ids ? s THEN
                RETURN ids -> s;
            END IF;
            IF in_subject AND codes ? s THEN
                RETURN codes -> s;
            END IF;
            RETURN doc;
        WHEN 'object' THEN
            result := '{}'::jsonb;
            FOR k, v IN SELECT j.key, j.value FROM jsonb_each(doc) j LOOP
                nk := k;
                IF ids ? k THEN
                    nk := ids ->> k;
                ELSIF in_subject AND codes ? k THEN
                    nk := codes ->> k;
                END IF;
                -- Object đã có mục của môn mới: giữ mục đó, bỏ mục của môn cũ.
                CONTINUE WHEN nk <> k AND doc ? nk;
                result := result || jsonb_build_object(
                        nk, pg_temp.thi360_merge_subject_json(v, in_subject OR k ~* 'subject', ids, codes, targets));
            END LOOP;
            RETURN result;
        WHEN 'array' THEN
            result := '[]'::jsonb;
            FOR e IN SELECT a.value FROM jsonb_array_elements(doc) WITH ORDINALITY a(value, ord) ORDER BY a.ord LOOP
                ne := pg_temp.thi360_merge_subject_json(e, in_subject, ids, codes, targets);
                -- ["TIN", "INFORMATICS"] thành một phần tử.
                CONTINUE WHEN jsonb_typeof(ne) = 'string' AND targets ? (ne #>> '{}')
                        AND result @> jsonb_build_array(ne);
                result := result || jsonb_build_array(ne);
            END LOOP;
            RETURN result;
        ELSE
            RETURN doc;
    END CASE;
END
$fn$;

DO $migration$
DECLARE
    v_subject_group constant uuid := '00000000-0000-7000-8100-000000000002'::uuid;
    r record;
    c record;
    v_new_id uuid;
    v_new_code text;
    v_ids jsonb := '{}'::jsonb;
    v_codes jsonb := '{}'::jsonb;
    v_targets jsonb := '{}'::jsonb;
    v_old_ids uuid[] := '{}';
    v_needles text[] := '{}';
    v_rows bigint;
BEGIN
    CREATE TEMP TABLE thi360_subject_merge (old_id uuid PRIMARY KEY, old_code text NOT NULL, new_id uuid NOT NULL, new_code text NOT NULL);

    FOR r IN
        SELECT *
        FROM (VALUES
            ('TIN', '00000000-0000-7000-8200-000000000209'::uuid, 'INFORMATICS', '00000000-0000-7000-8400-000000000215'::uuid),
            ('GDKTPL', '00000000-0000-7000-8200-000000000210'::uuid, 'ECON_LAW', '00000000-0000-7000-8400-000000000214'::uuid),
            ('CNCN', '00000000-0000-7000-8200-000000000211'::uuid, 'TECH_INDUSTRY', '00000000-0000-7000-8400-000000000216'::uuid),
            ('CNNN', '00000000-0000-7000-8200-000000000212'::uuid, 'TECH_AGRICULTURE', '00000000-0000-7000-8400-000000000217'::uuid)
        ) AS m(old_code, old_id, new_code, new_id)
    LOOP
        v_new_id := NULL;
        v_new_code := NULL;
        SELECT i.id, i.code INTO v_new_id, v_new_code
        FROM catalog.catalog_item i
        WHERE i.group_id = v_subject_group
          AND (i.code_normalized = lower(r.new_code) OR i.id = r.new_id)
        ORDER BY (i.code_normalized = lower(r.new_code)) DESC
        LIMIT 1;

        FOR c IN
            SELECT i.id, i.code
            FROM catalog.catalog_item i
            WHERE i.group_id = v_subject_group
              AND (i.code_normalized = lower(r.old_code) OR i.id = r.old_id)
              AND i.id IS DISTINCT FROM v_new_id
            ORDER BY (i.code_normalized = lower(r.old_code)) DESC, i.id
        LOOP
            IF v_new_id IS NULL THEN
                -- Không còn môn mới (hiếm): môn cũ giữ id và nhận mã mới, không có gì phải chuyển.
                UPDATE catalog.catalog_item
                SET code = r.new_code, code_normalized = lower(r.new_code), version = version + 1, updated_at = now()
                WHERE id = c.id;
                RAISE NOTICE 'subject % (%) takes code % (no % item to merge into)', c.code, c.id, r.new_code, r.new_code;
                v_new_id := c.id;
                v_new_code := r.new_code;
                CONTINUE;
            END IF;
            INSERT INTO thi360_subject_merge VALUES (c.id, c.code, v_new_id, v_new_code);
            RAISE NOTICE 'subject % (%) merges into % (%)', c.code, c.id, v_new_code, v_new_id;
        END LOOP;
    END LOOP;

    IF NOT EXISTS (SELECT 1 FROM thi360_subject_merge) THEN
        DROP TABLE thi360_subject_merge;
        RETURN;
    END IF;

    SELECT jsonb_object_agg(old_id::text, new_id::text), array_agg(old_id)
    INTO v_ids, v_old_ids
    FROM thi360_subject_merge;
    -- Mã chuẩn cũ và mã hiện tại của item cũ (nếu admin đã đổi) đều trỏ về mã mới.
    SELECT jsonb_object_agg(code, new_code), jsonb_object_agg(new_code, true) || jsonb_object_agg(new_id::text, true)
    INTO v_codes, v_targets
    FROM (
        SELECT DISTINCT x.code, m.new_code, m.new_id
        FROM thi360_subject_merge m
        CROSS JOIN LATERAL (VALUES (m.old_code),
                                   (CASE m.new_code WHEN 'INFORMATICS' THEN 'TIN' WHEN 'ECON_LAW' THEN 'GDKTPL'
                                                    WHEN 'TECH_INDUSTRY' THEN 'CNCN' WHEN 'TECH_AGRICULTURE' THEN 'CNNN' END)) x(code)
        WHERE x.code IS NOT NULL
    ) codes;
    SELECT array_agg(DISTINCT n) INTO v_needles
    FROM (
        SELECT jsonb_object_keys(v_ids) AS n
        UNION ALL
        SELECT '"' || jsonb_object_keys(v_codes) || '"'
    ) needles;

    -- 1. Liên kết giữa các giá trị danh mục (gốc cây kiến thức gắn môn, môn gắn kỳ...), cả hai chiều.
    INSERT INTO catalog.catalog_item_ref (item_id, ref_item_id, created_by, created_at)
    SELECT m.new_id, x.ref_item_id, x.created_by, x.created_at
    FROM catalog.catalog_item_ref x
    JOIN thi360_subject_merge m ON m.old_id = x.item_id
    WHERE x.ref_item_id <> m.new_id AND NOT x.ref_item_id = ANY (v_old_ids)
    ON CONFLICT (item_id, ref_item_id) DO NOTHING;
    INSERT INTO catalog.catalog_item_ref (item_id, ref_item_id, created_by, created_at)
    SELECT x.item_id, m.new_id, x.created_by, x.created_at
    FROM catalog.catalog_item_ref x
    JOIN thi360_subject_merge m ON m.old_id = x.ref_item_id
    WHERE x.item_id <> m.new_id AND NOT x.item_id = ANY (v_old_ids)
    ON CONFLICT (item_id, ref_item_id) DO NOTHING;
    DELETE FROM catalog.catalog_item_ref
    WHERE item_id = ANY (v_old_ids) OR ref_item_id = ANY (v_old_ids);

    -- 2. Tổ hợp: phiên bản đã có môn mới thì bỏ dòng môn cũ, rồi đánh lại position liền nhau.
    CREATE TEMP TABLE thi360_touched_combination AS
    SELECT DISTINCT cs.combination_version_id
    FROM catalog.combination_subject cs
    WHERE cs.subject_item_id = ANY (v_old_ids);

    DELETE FROM catalog.combination_subject cs
    USING thi360_subject_merge m
    WHERE cs.subject_item_id = m.old_id
      AND EXISTS (SELECT 1 FROM catalog.combination_subject o
                  WHERE o.combination_version_id = cs.combination_version_id AND o.subject_item_id = m.new_id);
    UPDATE catalog.combination_subject cs
    SET subject_item_id = m.new_id
    FROM thi360_subject_merge m
    WHERE cs.subject_item_id = m.old_id;

    UPDATE catalog.combination_subject cs
    SET position = cs.position + 1000000
    WHERE cs.combination_version_id IN (SELECT combination_version_id FROM thi360_touched_combination);
    UPDATE catalog.combination_subject cs
    SET position = ranked.new_position
    FROM (
        SELECT combination_version_id, subject_item_id,
               row_number() OVER (PARTITION BY combination_version_id ORDER BY position) - 1 AS new_position
        FROM catalog.combination_subject
        WHERE combination_version_id IN (SELECT combination_version_id FROM thi360_touched_combination)
    ) ranked
    WHERE cs.combination_version_id = ranked.combination_version_id
      AND cs.subject_item_id = ranked.subject_item_id;
    DROP TABLE thi360_touched_combination;

    -- 3. Cột uuid trỏ tới môn.
    UPDATE exam.exam t SET subject_item_id = m.new_id
    FROM thi360_subject_merge m WHERE t.subject_item_id = m.old_id;
    UPDATE exam.exam_block_ref t SET subject_item_id = m.new_id
    FROM thi360_subject_merge m WHERE t.subject_item_id = m.old_id;
    UPDATE questionbank.question t SET subject_item_id = m.new_id
    FROM thi360_subject_merge m WHERE t.subject_item_id = m.old_id;
    UPDATE attempt.attempt t SET subject_item_id = m.new_id
    FROM thi360_subject_merge m WHERE t.subject_item_id = m.old_id;
    UPDATE attempt.attempt_item t SET subject_item_id = m.new_id
    FROM thi360_subject_merge m WHERE t.subject_item_id = m.old_id;
    UPDATE commerce.storefront_product t SET scope_item_id = m.new_id
    FROM thi360_subject_merge m WHERE t.scope_item_id = m.old_id;

    -- 4. Mẫu đề tham chiếu môn bằng mã.
    UPDATE exam.exam_template t SET subject_code = v_codes ->> t.subject_code
    WHERE v_codes ? t.subject_code;

    -- 5. Revision nguồn câu theo môn: tập câu của môn mới vừa đổi, nên revision mới lớn hơn cả hai.
    INSERT INTO questionbank.question_source_revision AS q (subject_item_id, revision)
    SELECT m.new_id, max(o.revision) + 1
    FROM questionbank.question_source_revision o
    JOIN thi360_subject_merge m ON m.old_id = o.subject_item_id
    GROUP BY m.new_id
    ON CONFLICT (subject_item_id) DO UPDATE SET revision = greatest(q.revision, EXCLUDED.revision - 1) + 1;
    DELETE FROM questionbank.question_source_revision WHERE subject_item_id = ANY (v_old_ids);

    -- 6. Mảng môn của sản phẩm cửa hàng: thay id rồi bỏ trùng, giữ thứ tự xuất hiện đầu tiên.
    UPDATE commerce.storefront_product p
    SET subject_item_ids = (
        SELECT array_agg(u.id ORDER BY u.first_pos)
        FROM (
            SELECT coalesce(m.new_id, s.id) AS id, min(s.pos) AS first_pos
            FROM unnest(p.subject_item_ids) WITH ORDINALITY s(id, pos)
            LEFT JOIN thi360_subject_merge m ON m.old_id = s.id
            GROUP BY coalesce(m.new_id, s.id)
        ) u)
    WHERE p.subject_item_ids && v_old_ids;

    -- 7. Mọi cột jsonb của các schema nghiệp vụ (bảng thường và bảng cha phân vùng; bỏ cột sinh tự động).
    FOR c IN
        SELECT n.nspname AS schema_name, cl.relname AS table_name, a.attname AS column_name
        FROM pg_attribute a
        JOIN pg_class cl ON cl.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = cl.relnamespace
        WHERE n.nspname IN ('catalog', 'classroom', 'questionbank', 'exam', 'commerce', 'attempt')
          AND cl.relkind IN ('r', 'p')
          AND NOT cl.relispartition
          AND a.attnum > 0
          AND NOT a.attisdropped
          AND a.attgenerated = ''
          AND a.atttypid = 'jsonb'::regtype
        ORDER BY 1, 2, 3
    LOOP
        EXECUTE format(
                'UPDATE %1$I.%2$I SET %3$I = pg_temp.thi360_merge_subject_json(%3$I, false, $1, $2, $3)'
                        || ' WHERE %3$I IS NOT NULL AND EXISTS (SELECT 1 FROM unnest($4) n WHERE strpos(%3$I::text, n) > 0)',
                c.schema_name, c.table_name, c.column_name)
            USING v_ids, v_codes, v_targets, v_needles;
        GET DIAGNOSTICS v_rows = ROW_COUNT;
        IF v_rows > 0 THEN
            RAISE NOTICE 'subject merge: %.%.% rows checked %', c.schema_name, c.table_name, c.column_name, v_rows;
        END IF;
    END LOOP;

    -- 8. Xóa môn cũ.
    DELETE FROM catalog.catalog_item WHERE id = ANY (v_old_ids);

    DROP TABLE thi360_subject_merge;
END
$migration$;

DROP FUNCTION pg_temp.thi360_merge_subject_json(jsonb, boolean, jsonb, jsonb, jsonb);
