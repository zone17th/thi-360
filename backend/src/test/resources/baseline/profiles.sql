-- The profile of each of the 9 kinds, as the administration screen would save it; a profile is configuration, no migration holds it.
INSERT INTO exam.exam_kind_profile (exam_item_id, scopes, template_by, timing, max_score, reference_max, practice_scoring, tf_scoring, mc_rule, revision)
SELECT i.id, p.scopes::text[], p.template_by, p.timing, p.max_score, p.reference_max, p.practice_scoring, p.tf::jsonb, p.mc_rule, 1
FROM (VALUES
  ('HSA',    '{FULL,PART,SUBJECT}', 'KIND',    'PER_PART', 150, NULL::numeric, 'RAW',    '{"method":"PER_STATEMENT","table":[],"statementPoints":null}', 'ALL_OR_NOTHING'),
  ('QDA',    '{FULL,PART,SUBJECT}', 'KIND',    'PER_PART', 150, NULL,          'RAW',    '{"method":"PER_STATEMENT","table":[],"statementPoints":null}', 'ALL_OR_NOTHING'),
  ('BCA',    '{FULL,PART,SUBJECT}', 'KIND',    'SHARED',   100, NULL,          'RAW',    '{"method":"PER_STATEMENT","table":[],"statementPoints":null}', 'ALL_OR_NOTHING'),
  ('VACT',   '{FULL,PART,SUBJECT}', 'KIND',    'SHARED',   NULL, 1200,         'LINEAR', '{"method":"PER_STATEMENT","table":[],"statementPoints":null}', 'ALL_OR_NOTHING'),
  ('SPT',    '{SUBJECT,PART}',      'SUBJECT', 'PER_PART', 10,  NULL,          'RAW',    '{"method":"COUNT_TABLE","table":[0.1,0.25,0.5,1],"statementPoints":null}', 'ALL_OR_NOTHING'),
  ('SP2E',   '{SUBJECT,PART}',      'SUBJECT', 'PER_PART', 10,  NULL,          'RAW',    '{"method":"COUNT_TABLE","table":[0.1,0.25,0.5,1],"statementPoints":null}', 'ALL_OR_NOTHING'),
  ('THPTQG', '{SUBJECT,PART}',      'SUBJECT', 'PER_PART', 10,  NULL,          'RAW',    '{"method":"COUNT_TABLE","table":[0.1,0.25,0.5,1],"statementPoints":null}', 'ALL_OR_NOTHING'),
  ('HSCA',   '{SUBJECT,PART}',      'SUBJECT', 'SHARED',   NULL, NULL,         'RAW',    '{"method":"PER_STATEMENT","table":[],"statementPoints":null}', 'PARTIAL'),
  ('VSAT',   '{SUBJECT,PART}',      'SUBJECT', 'SHARED',   NULL, NULL,         'RAW',    '{"method":"COUNT_TABLE","table":[1,2,3,6],"statementPoints":null}', 'ALL_OR_NOTHING')
) AS p(code, scopes, template_by, timing, max_score, reference_max, practice_scoring, tf, mc_rule)
JOIN catalog.catalog_item i ON i.code = p.code
JOIN catalog.catalog_group g ON g.id = i.group_id AND g.code = 'EXAM';

-- The question tags the exam templates of the migrations name; like the profiles, a tag is a value an administrator adds.
INSERT INTO catalog.catalog_item (id, group_id, code, code_normalized, value, name_vi, name_en, display_order, status, is_system, depth, path)
SELECT t.id::uuid, g.id, t.code, lower(t.code), t.value, t.code, t.code, t.value, 1, false, 1, '/' || t.id || '/'
FROM (VALUES
  ('ba5e0000-0000-7000-8000-00000000f001', 'ANH_DIEN_CUM_CAU', 1),
  ('ba5e0000-0000-7000-8000-00000000f002', 'ANH_DIEN_DAT_TUONG_DUONG', 2),
  ('ba5e0000-0000-7000-8000-00000000f003', 'ANH_DIEN_TU', 3),
  ('ba5e0000-0000-7000-8000-00000000f004', 'ANH_DOC_DIEN', 4),
  ('ba5e0000-0000-7000-8000-00000000f005', 'ANH_DOC_DIEN_CAU', 5),
  ('ba5e0000-0000-7000-8000-00000000f006', 'ANH_DOC_HIEU', 6),
  ('ba5e0000-0000-7000-8000-00000000f007', 'ANH_DOC_HIEU_1', 7),
  ('ba5e0000-0000-7000-8000-00000000f008', 'ANH_DOC_HIEU_2', 8),
  ('ba5e0000-0000-7000-8000-00000000f009', 'ANH_DONG_NGHIA', 9),
  ('ba5e0000-0000-7000-8000-00000000f010', 'ANH_GIAO_TIEP', 10),
  ('ba5e0000-0000-7000-8000-00000000f011', 'ANH_HOAN_THANH_CAU', 11),
  ('ba5e0000-0000-7000-8000-00000000f012', 'ANH_HOI_THOAI', 12),
  ('ba5e0000-0000-7000-8000-00000000f013', 'ANH_KET_HOP_CAU', 13),
  ('ba5e0000-0000-7000-8000-00000000f014', 'ANH_PHAT_AM', 14),
  ('ba5e0000-0000-7000-8000-00000000f015', 'ANH_PHAT_HIEN_LOI', 15),
  ('ba5e0000-0000-7000-8000-00000000f016', 'ANH_SAP_XEP_DOAN', 16),
  ('ba5e0000-0000-7000-8000-00000000f017', 'ANH_SAP_XEP_HOI_THOAI', 17),
  ('ba5e0000-0000-7000-8000-00000000f018', 'ANH_SUY_LUAN', 18),
  ('ba5e0000-0000-7000-8000-00000000f019', 'ANH_THONG_BAO', 19),
  ('ba5e0000-0000-7000-8000-00000000f020', 'ANH_TRAI_NGHIA', 20),
  ('ba5e0000-0000-7000-8000-00000000f021', 'ANH_TRONG_AM', 21),
  ('ba5e0000-0000-7000-8000-00000000f022', 'ANH_TU_DUY_LOGIC', 22),
  ('ba5e0000-0000-7000-8000-00000000f023', 'ANH_TU_VUNG_NGU_PHAP', 23),
  ('ba5e0000-0000-7000-8000-00000000f024', 'ANH_VIET_LAI_CAU', 24),
  ('ba5e0000-0000-7000-8000-00000000f025', 'ANH_WORD_FORMATION', 25),
  ('ba5e0000-0000-7000-8000-00000000f026', 'DIA_BANG_SO_LIEU', 26),
  ('ba5e0000-0000-7000-8000-00000000f027', 'DIA_BIEU_DO', 27),
  ('ba5e0000-0000-7000-8000-00000000f028', 'DIA_CAU_KY_NANG', 28),
  ('ba5e0000-0000-7000-8000-00000000f029', 'SU_TU_LIEU_LICH_SU', 29),
  ('ba5e0000-0000-7000-8000-00000000f030', 'TOAN_DU_LIEU_TONG_HOP', 30),
  ('ba5e0000-0000-7000-8000-00000000f031', 'VAN_CAP_TU_DIEN', 31),
  ('ba5e0000-0000-7000-8000-00000000f032', 'VAN_KHOA_HOC', 32),
  ('ba5e0000-0000-7000-8000-00000000f033', 'VAN_KHOA_HOC_CHINH_LUAN', 33),
  ('ba5e0000-0000-7000-8000-00000000f034', 'VAN_NGHI_LUAN', 34),
  ('ba5e0000-0000-7000-8000-00000000f035', 'VAN_NGHI_LUAN_XA_HOI', 35),
  ('ba5e0000-0000-7000-8000-00000000f036', 'VAN_NGU_LIEU_MOT_CAU', 36),
  ('ba5e0000-0000-7000-8000-00000000f037', 'VAN_THIEU_NHI', 37),
  ('ba5e0000-0000-7000-8000-00000000f038', 'VAN_THO', 38),
  ('ba5e0000-0000-7000-8000-00000000f039', 'VAN_THONG_TIN', 39),
  ('ba5e0000-0000-7000-8000-00000000f040', 'VAN_THONG_TIN_NGHI_LUAN', 40),
  ('ba5e0000-0000-7000-8000-00000000f041', 'VAN_TRUYEN', 41),
  ('ba5e0000-0000-7000-8000-00000000f042', 'VAN_TU_KHAC_NHOM', 42),
  ('ba5e0000-0000-7000-8000-00000000f043', 'VAN_TU_SAI', 43),
  ('ba5e0000-0000-7000-8000-00000000f044', 'VAN_VAN_XUOI', 44)
) AS t(id, code, value)
JOIN catalog.catalog_group g ON g.code = 'QUESTION_TAG';
