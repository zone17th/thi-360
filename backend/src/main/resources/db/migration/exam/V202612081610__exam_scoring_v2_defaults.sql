-- UNI-1744 v2: mẫu quy tắc chấm dùng lại và bộ quy tắc mặc định theo cặp (loại đề × dạng câu) cho 10 kỳ thi.

CREATE TABLE exam.scoring_rule_template (
    code text PRIMARY KEY,
    name text NOT NULL,
    name_en text,
    question_type text NOT NULL,
    rule jsonb NOT NULL,
    status text NOT NULL DEFAULT 'OFFICIAL' CHECK (status IN ('OFFICIAL', 'CONVENTION', 'UNDEFINED')),
    source text,
    updated_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(),
    revision bigint NOT NULL DEFAULT 0
);

CREATE TABLE exam.exam_kind_scoring_default (
    kind_code text NOT NULL,
    question_type text NOT NULL,
    rule_template_code text REFERENCES exam.scoring_rule_template (code),
    rule jsonb,
    status text NOT NULL DEFAULT 'OFFICIAL' CHECK (status IN ('OFFICIAL', 'CONVENTION', 'UNDEFINED')),
    source text,
    updated_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(),
    revision bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (kind_code, question_type),
    CONSTRAINT chk_kind_default_rule_or_template CHECK (rule_template_code IS NOT NULL OR rule IS NOT NULL)
);

-- 3 mẫu quy tắc tái sử dụng (sửa một chỗ cập nhật mọi nơi dùng)
INSERT INTO exam.scoring_rule_template (code, name, name_en, question_type, rule, status, source) VALUES
  ('TF_STAIRCASE_BGD_2025',
   'Đúng/Sai bậc thang BGD 2025',
   'True/False staircase MOET 2025',
   'TRUE_FALSE',
   '{"mode":"COUNT_TABLE","levels":[0,0.1,0.25,0.5,1],"blankPoints":0}'::jsonb,
   'OFFICIAL',
   'Bộ GD&ĐT 2025 (THPTQG, SPT)'),
  ('TF_STAIRCASE_VSAT',
   'Đúng/Sai bậc thang V-SAT',
   'True/False staircase V-SAT',
   'TRUE_FALSE',
   '{"mode":"COUNT_TABLE","levels":[0,1,2,3,6],"blankPoints":0}'::jsonb,
   'OFFICIAL',
   'V-SAT (0 / 1 / 2 / 3 / 6)'),
  ('TF_STAIRCASE_SP2E_08',
   'Đúng/Sai bậc thang SP2E (0,8 đ)',
   'True/False staircase SP2E (0.8 pts)',
   'TRUE_FALSE',
   '{"mode":"COUNT_TABLE","levels":[0,0.08,0.2,0.4,0.8],"blankPoints":0}'::jsonb,
   'OFFICIAL',
   'SP2E 2026 (GDKT&PL, BA chốt 08/12)')
ON CONFLICT (code) DO NOTHING;

-- Bộ quy tắc mặc định cho 10 loại đề × dạng câu
INSERT INTO exam.exam_kind_scoring_default (kind_code, question_type, rule_template_code, rule, status, source) VALUES
  -- 1. THPTQG
  ('THPTQG', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'Bộ GD&ĐT 2025'),
  ('THPTQG', 'TRUE_FALSE', 'TF_STAIRCASE_BGD_2025', NULL, 'OFFICIAL', 'Bộ GD&ĐT 2025'),
  ('THPTQG', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'Bộ GD&ĐT 2025'),
  ('THPTQG', 'ESSAY', NULL, '{"mode":"MANUAL","points":1}'::jsonb, 'OFFICIAL', 'Bộ GD&ĐT 2025'),

  -- 2. SPT (dùng chung mẫu Đúng/Sai bậc thang BGD 2025 với THPTQG)
  ('SPT', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'ĐHSP Hà Nội (SPT 2025)'),
  ('SPT', 'TRUE_FALSE', 'TF_STAIRCASE_BGD_2025', NULL, 'OFFICIAL', 'ĐHSP Hà Nội (SPT 2025)'),
  ('SPT', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'ĐHSP Hà Nội (SPT 2025)'),
  ('SPT', 'ESSAY', NULL, '{"mode":"MANUAL","points":1}'::jsonb, 'OFFICIAL', 'ĐHSP Hà Nội (SPT 2025)'),

  -- 3. SP2E (nhiều đáp án chưa xác định, người soạn tự nhập; Đúng/Sai 0,25 đ/ý theo SP2E Toán)
  ('SP2E', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":0.2,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'ĐHSP Hà Nội 2 (SP2E)'),
  ('SP2E', 'TRUE_FALSE', NULL, '{"mode":"PER_UNIT","unitPoints":0.25,"blankPoints":0}'::jsonb, 'OFFICIAL', 'SP2E Toán (0,25 đ/ý)'),
  ('SP2E', 'MULTIPLE_CHOICE', NULL, '{"mode":"MULTI_ANSWER","points":0.25,"multiAnswer":{"tables":{},"nonNegative":true},"blankPoints":0}'::jsonb, 'UNDEFINED', 'Chờ xác nhận quy tắc nhiều đáp án SP2E Toán'),
  ('SP2E', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'SP2E 2026'),
  ('SP2E', 'MATCHING', NULL, '{"mode":"PER_UNIT","unitPoints":0.2,"blankPoints":0}'::jsonb, 'OFFICIAL', 'SP2E 2025 (0,2 đ/cặp)'),
  ('SP2E', 'ESSAY', NULL, '{"mode":"MANUAL","points":1}'::jsonb, 'CONVENTION', 'SP2E'),

  -- 4. HSCA (nhiều đáp án theo BA chốt 08/12: 1 đúng = 0,125, giữa = 0, đủ = 0,25, chọn sai mất cả câu, Chính thức)
  ('HSCA', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước luyện tập H-SCA'),
  ('HSCA', 'MULTIPLE_CHOICE', NULL, '{"mode":"MULTI_ANSWER","points":0.25,"multiAnswer":{"tables":{"2":[0.125,0.25],"3":[0.125,0,0.25],"4":[0.125,0,0,0.25]},"wrongPolicy":"ZERO_QUESTION","nonNegative":true},"blankPoints":0}'::jsonb, 'OFFICIAL', 'H-SCA (BA chốt 08/12)'),
  ('HSCA', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":0.25,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước luyện tập H-SCA'),
  ('HSCA', 'CLOZE', NULL, '{"mode":"PER_UNIT","unitPoints":0.25,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước luyện tập H-SCA'),
  ('HSCA', 'ESSAY', NULL, '{"mode":"MANUAL","points":1}'::jsonb, 'CONVENTION', 'H-SCA'),

  -- 5. VSAT
  ('VSAT', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":6,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'V-SAT (6 đ/câu)'),
  ('VSAT', 'TRUE_FALSE', 'TF_STAIRCASE_VSAT', NULL, 'OFFICIAL', 'V-SAT (0 / 1 / 2 / 3 / 6)'),
  ('VSAT', 'MATCHING', NULL, '{"mode":"PER_UNIT","unitPoints":1.5,"blankPoints":0}'::jsonb, 'OFFICIAL', 'V-SAT (1,5 đ/cặp, tối đa 6)'),
  ('VSAT', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":6,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'V-SAT (6 đ/câu)'),
  ('VSAT', 'CLOZE', NULL, '{"mode":"PER_UNIT","unitPoints":6,"blankPoints":0}'::jsonb, 'OFFICIAL', 'V-SAT (6 đ/ô)'),
  ('VSAT', 'ESSAY', NULL, '{"mode":"MANUAL","points":30}'::jsonb, 'OFFICIAL', 'V-SAT Ngữ văn (30 đ)'),

  -- 6. HSA
  ('HSA', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'ĐHQG Hà Nội (HSA)'),
  ('HSA', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'ĐHQG Hà Nội (HSA)'),
  ('HSA', 'CLOZE', NULL, '{"mode":"PER_UNIT","unitPoints":1,"blankPoints":0}'::jsonb, 'OFFICIAL', 'ĐHQG Hà Nội (HSA)'),

  -- 7. QDA
  ('QDA', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'Đánh giá năng lực QDA'),
  ('QDA', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'Đánh giá năng lực QDA'),

  -- 8. BCA (BA chốt 08/12: sai và bỏ trống 0 điểm, Chính thức)
  ('BCA', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'Bộ Công an (BCA, BA chốt 08/12)'),
  ('BCA', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'OFFICIAL', 'Bộ Công an (BCA, BA chốt 08/12)'),
  ('BCA', 'ESSAY', NULL, '{"mode":"MANUAL","points":25}'::jsonb, 'OFFICIAL', 'Bộ Công an (BCA)'),

  -- 9. TSA (Đúng/Sai, Kéo thả, Ghép đôi đúng hết mới được điểm)
  ('TSA', 'SINGLE_CHOICE', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước phòng luyện TSA'),
  ('TSA', 'TRUE_FALSE', NULL, '{"mode":"ALL_OR_NOTHING","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước phòng luyện TSA (đúng hết mới được điểm)'),
  ('TSA', 'MATCHING', NULL, '{"mode":"ALL_OR_NOTHING","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước phòng luyện TSA (đúng hết mới được điểm)'),
  ('TSA', 'SHORT_ANSWER', NULL, '{"mode":"FIXED_POINTS","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước phòng luyện TSA'),
  ('TSA', 'CLOZE', NULL, '{"mode":"ALL_OR_NOTHING","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước phòng luyện TSA (đúng hết mới được điểm)'),
  ('TSA', 'MULTIPLE_CHOICE', NULL, '{"mode":"ALL_OR_NOTHING","points":1,"wrongPoints":0,"blankPoints":0}'::jsonb, 'CONVENTION', 'Quy ước phòng luyện TSA'),

  -- 10. VACT (Quy đổi theo IRT: 300 điểm/phần)
  ('VACT', 'SINGLE_CHOICE', NULL, '{"mode":"IRT","partMaxPoints":300,"blankPoints":0}'::jsonb, 'CONVENTION', 'ĐHQG TP.HCM (V-ACT IRT 300 đ/phần)'),
  ('VACT', 'SHORT_ANSWER', NULL, '{"mode":"IRT","partMaxPoints":300,"blankPoints":0}'::jsonb, 'CONVENTION', 'ĐHQG TP.HCM (V-ACT IRT 300 đ/phần)')
ON CONFLICT (kind_code, question_type) DO NOTHING;
