// TSA (Đánh giá tư duy) templates, UNI-1764 (08/12): all 5 subjects use the HSA Math matrix layout
// with no default MAPID restriction (mapidMode / mapidRules omitted, like HSA Math).
import {assignGroups} from './groups.mjs';

const grades = ['G10', 'G11', 'G12'];
const values = (codes, counts) => codes.flatMap((code, i) => counts[i] ? [{code, value: counts[i]}] : []);
const matrix = (byGrade, levels, byDifficulty) => ({
  mode: 'SEPARATE', unit: 'COUNT', basis: 'QUESTION', gradeEnforcement: 'REQUIRED', difficultyEnforcement: 'REQUIRED',
  byGrade: values(grades, byGrade), byDifficulty: values(levels, byDifficulty)
});
const shapes = {SINGLE_CHOICE: {optionsIn: [4]}, TRUE_FALSE: {statementsIn: [3, 4]}};
const shaped = type => shapes[type] ? {itemShape: shapes[type]} : {};
const block = (name, questionType, questionCount, extra = {}) =>
  ({name, questionType, questionCount, requiredPointsPerQuestion: 1, ...extra});

// [chuyên đề, lớp, nội dung, dạng, mức]: appendix A, in position order (tallied into the Math matrix).
const TN = 'SINGLE_CHOICE', DS = 'TRUE_FALSE', DIEN = 'SHORT_ANSWER', KT = 'MATCHING';
const positions = [
  ['Mệnh đề – Tập hợp', 10, 'Tập hợp, phép toán tập hợp', TN, 'NB'],
  ['BPT – Hệ BPT', 10, 'Bất phương trình bậc hai, dấu tam thức', TN, 'TH'],
  ['Hệ thức lượng', 10, 'Bài toán thực tế hệ thức lượng trong tam giác', DIEN, 'VD'],
  ['Vectơ', 10, 'Phép toán vectơ, tích vô hướng', TN, 'TH'],
  ['Hình Oxy', 10, 'Đường thẳng – đường tròn', DS, 'VD'],
  ['Tổ hợp – Đếm', 10, 'Quy tắc đếm, hoán vị, chỉnh hợp, tổ hợp', DIEN, 'TH'],
  ['Lượng giác', 11, 'Công thức lượng giác', TN, 'NB'],
  ['Lượng giác', 11, 'Phương trình lượng giác', TN, 'TH'],
  ['Lượng giác', 11, 'Mô hình thực tế hàm lượng giác (dao động, chu kỳ)', DIEN, 'VD'],
  ['Dãy số – Cấp số', 11, 'Bài toán thực tế cấp số cộng', DIEN, 'TH'],
  ['Dãy số – Cấp số', 11, 'Cấp số nhân', TN, 'TH'],
  ['Giới hạn', 11, 'Giới hạn dãy số, hàm số', TN, 'TH'],
  ['Giới hạn', 11, 'Hàm số liên tục', DS, 'TH'],
  ['Mũ – Loga', 11, 'Tính chất lũy thừa, logarit', TN, 'NB'],
  ['Mũ – Loga', 11, 'Phương trình, bất phương trình mũ – logarit', TN, 'TH'],
  ['Mũ – Loga', 11, 'Thực tế: lãi suất, tăng trưởng, phân rã', DIEN, 'VD'],
  ['Đạo hàm', 11, 'Ý nghĩa vật lí của đạo hàm (vận tốc, gia tốc)', DIEN, 'VD'],
  ['Quan hệ vuông góc', 11, 'Góc giữa đường thẳng và mặt phẳng', TN, 'TH'],
  ['Quan hệ vuông góc', 11, 'Khoảng cách', TN, 'VD'],
  ['Thống kê', 11, 'Số đặc trưng mẫu số liệu ghép nhóm', DS, 'TH'],
  ['Xác suất', 11, 'Xác suất cổ điển, quy tắc cộng – nhân', DIEN, 'VD'],
  ['Hàm số', 12, 'Tính đơn điệu', TN, 'TH'],
  ['Hàm số', 12, 'Cực trị', DS, 'TH'],
  ['Hàm số', 12, 'GTLN – GTNN, bài toán tối ưu thực tế', DIEN, 'VD'],
  ['Hàm số', 12, 'Tiệm cận', TN, 'NB'],
  ['Hàm số', 12, 'Đọc đồ thị, bảng biến thiên', KT, 'TH'],
  ['Hàm số', 12, 'Tương giao đồ thị có tham số m', TN, 'VDC'],
  ['Nguyên hàm – Tích phân', 12, 'Công thức nguyên hàm', TN, 'TH'],
  ['Nguyên hàm – Tích phân', 12, 'Tính chất và cách tính tích phân', DS, 'VD'],
  ['Nguyên hàm – Tích phân', 12, 'Ứng dụng tính diện tích, thể tích', DIEN, 'VD'],
  ['Nguyên hàm – Tích phân', 12, 'Bài toán chuyển động', TN, 'VD'],
  ['Hình Oxyz', 12, 'Vectơ và tọa độ trong không gian', TN, 'TH'],
  ['Hình Oxyz', 12, 'Phương trình mặt phẳng, đường thẳng', DS, 'VD'],
  ['Hình Oxyz', 12, 'Mặt cầu', TN, 'VD'],
  ['Hình Oxyz', 12, 'Bài toán thực tế trong không gian (khoảng cách, vị trí)', DIEN, 'VDC'],
  ['Thống kê', 12, 'Độ phân tán: khoảng tứ phân vị, phương sai, độ lệch chuẩn', TN, 'TH'],
  ['Xác suất có điều kiện', 12, 'Xác suất có điều kiện', DS, 'VD'],
  ['Xác suất có điều kiện', 12, 'Xác suất toàn phần, công thức Bayes', KT, 'VDC'],
  // D-13, D-13a: the two "Tổng hợp" rows count in grade 12.
  ['Tổng hợp', 12, 'Suy luận logic, bài toán số học', DIEN, 'VDC'],
  ['Tổng hợp', 12, 'Mô hình hóa – tối ưu nhiều bước', TN, 'VDC']
];
const mathLevels = ['NB', 'TH', 'VD', 'VDC'];
const tally = (codes, picked) => codes.map(code => picked.filter(item => item === code).length);
// UNI-1764: Toán dùng ma trận của Toán HSA, dạng câu × lớp × mức độ cộng từ phụ lục A, không mặc định giới hạn MAPID.
const mathTypes = [['Một lựa chọn', TN], ['Điền đáp án', DIEN], ['Đúng/Sai', DS], ['Kéo thả', KT]];
const math = () => ({
  subjectCode: 'TOAN', questionCount: positions.length,
  matrix: matrix(tally([10, 11, 12], positions.map(p => p[1])), mathLevels, tally(mathLevels, positions.map(p => p[4]))),
  blocks: mathTypes.map(([name, type]) => block(name, type, positions.filter(p => p[3] === type).length, shaped(type)))
});

// UNI-1764 (08/12): Đọc hiểu (Ngữ văn) dùng ma trận như Toán HSA: 2 bài đọc × 10 câu con,
// độ khó cộng từ 10 vị trí × 2 bài đọc (4 NB, 8 TH, 8 VD), không chỉ tiêu khối lớp, không mặc định giới hạn MAPID.
const readingLevels = ['NB', 'TH', 'VD'];
const reading = () => ({
  subjectCode: 'VAN', questionCount: 20,
  matrix: matrix([], readingLevels, [4, 8, 8]),
  blocks: [block('Bài đọc', 'QUESTION_SET', 20, {setCount: 2, setSize: 10})]
});

// Khoa học: tổng câu, lớp [G10, G11, G12], mức [NB, TH, VD] theo phụ lục B.
const scienceLevels = ['NB', 'TH', 'VD'];
const science = {
  LY: {count: 14, grades: [5, 5, 4], levels: [3, 5, 6]},
  HOA: {count: 13, grades: [3, 5, 5], levels: [3, 6, 4]},
  SINH: {count: 13, grades: [3, 3, 7], levels: [3, 6, 4]}
};
// UNI-1764: mỗi môn khoa học dùng ma trận của Toán HSA, ba chùm cỡ cố định (2–3 chùm, 3–5 câu), không mặc định giới hạn MAPID.
const clusters = {LY: [[2, 5], [1, 4]], HOA: [[2, 4], [1, 5]], SINH: [[2, 4], [1, 5]]};
const scienceSection = subjectCode => {
  const {count, grades: byGrade, levels} = science[subjectCode];
  const blocks = clusters[subjectCode].map(([setCount, setSize]) =>
    block(`Chùm ${setSize} câu`, 'QUESTION_SET', setCount * setSize, {setCount, setSize}));
  if (blocks.reduce((sum, item) => sum + item.questionCount, 0) !== count) throw new Error(`Clusters of ${subjectCode} miss ${count}`);
  return {
    subjectCode, questionCount: count, matrix: matrix(byGrade, scienceLevels, levels),
    answerQuotas: {unit: 'COUNT', items: [{answerType: DIEN, value: 1, operator: 'AT_LEAST',
      answerFormats: ['INTEGER', 'DECIMAL', 'FRACTION']}]},
    blocks
  };
};

const part = (name, durationMinutes, sections) => {
  const count = sections.reduce((sum, section) => sum + section.questionCount, 0);
  return {name, durationMinutes, questionCount: count, questionCountOnPaper: count, questionCountRequired: count,
    maxPoints: count, participation: {mode: 'ALL'}, sections, options: []};
};
const mathPart = () => part('Tư duy Toán học', 60, [math()]);
const readingPart = () => part('Tư duy Đọc hiểu', 30, [reading()]);
const sciencePart = () => part('Tư duy Khoa học', 60, ['LY', 'HOA', 'SINH'].map(scienceSection));

const cluster = block => `CLUSTER_${block.setSize}`;
const groupSuffix = {TOAN: block => block.questionType, VAN: () => 'READING', LY: cluster, HOA: cluster, SINH: cluster};
const template = (code, scope, partCode, subjectCode, parts, durationMinutes, title) => {
  const count = parts.reduce((sum, part) => sum + part.questionCount, 0);
  const result = {code, kindCode: 'TSA', scope, partCode, subjectCode, structureYear: 2026, matrixYear: 2026,
    timing: 'PER_PART', durationMinutes, maxScore: count, expertNote: null,
    label: `TSA – ${title}`,
    summary: `${count} câu, thang ${count} điểm${durationMinutes ? `, ${durationMinutes} phút` : ''}.`,
    buildMode: 'STANDARD', isDefault: true, expected: {questions: count, maxPoints: count},
    idVersion: 'matrix',
    structure: {parts, examQuotas: []}};
  assignGroups(result, ({block, subjectCode}) => `TSA_${subjectCode}_${groupSuffix[subjectCode](block)}`);
  return result;
};
const subject = (code, name, section) =>
  template(`TSA_SUBJECT_${code}`, 'SUBJECT', null, code, [part(name, null, [section])], null, name);

export default [
  template('TSA_FULL', 'FULL', null, null, [mathPart(), readingPart(), sciencePart()], 150, 'Đầy đủ'),
  template('TSA_PART_MATH', 'PART', 'MATH', null, [mathPart()], 60, 'Tư duy Toán học'),
  template('TSA_PART_READING', 'PART', 'READING', null, [readingPart()], 30, 'Tư duy Đọc hiểu'),
  template('TSA_PART_SCIENCE', 'PART', 'SCIENCE', null, [sciencePart()], 60, 'Tư duy Khoa học'),
  subject('TOAN', 'Toán', math()),
  subject('VAN', 'Đọc hiểu', reading()),
  subject('LY', 'Vật lí', scienceSection('LY')),
  subject('HOA', 'Hóa học', scienceSection('HOA')),
  subject('SINH', 'Sinh học', scienceSection('SINH'))
];
