# baseline

Bộ đối chứng của mã sản phẩm ở commit B (`manifest.json`, trường `B`). Các kiểm thử `exam/baseline/*` và `SolverSeedStabilityTest` so kết quả
đang chạy với `expected/`; chúng không sửa thư mục này.

## Ghi và khóa

1. Ghi ở B: `./mvnw -Dit.test='*StabilityIT' -Dtest='SolverSeedStabilityTest' -Dbaseline.record=true verify`. Bộ ghi
   từ chối khi cây `src/main` khác B (`BaselinePreflight.requireRecordable`, SHA-256 trong `manifest.json`). Kết quả nằm ở
   `target/baseline-record/expected/`; chép sang `expected/`.
2. Khóa thành commit H có cha là B; H chỉ thêm tệp kiểm thử, không đổi `src/main` hay `pom.xml`.
3. SHA-256 của H và của `baseline/` nằm ở `run-manifest.json` ngoài kho; trong kho, hằng số
   `BaselinePreflight.CORPUS_SHA256` giữ cùng giá trị.
4. Máy chạy sạch kiểm `git diff B H -- backend/src/main backend/pom.xml` rỗng và SHA-256 khớp, rồi mới chạy ở chế độ chỉ đọc.

Cách tính SHA-256 của thư mục: ghép `"<sha256 tệp>  <đường dẫn>\n"` của mọi tệp, xếp theo byte của đường dẫn, rồi băm SHA-256.
Tương đương: `cd baseline && find . -type f | sed 's|^\./||' | LC_ALL=C sort | xargs sha256sum | sha256sum`.

## Nội dung

- `manifest.json`: B, các trường hợp `{kind, templateCode|structureFile, seeds}`, cách chuẩn hóa của từng loại băm.
- `profiles.sql`: hồ sơ của 9 kỳ, chép cố định theo giá trị hồ sơ đang dùng (không migration nào chứa; không nạp devdata khi chạy).
- `source.sql`: kho nguồn riêng, mã `BASE-*`, không dùng devdata. `structures/`, `answers/`: cấu trúc và bộ đáp án cố định.
- `legacy/`: cấu trúc cũ có số chỉ tiêu chủ đề khác 8. `openapi-mobile.json`: bản chép của `contracts/mobile/openapi-mobile.json` ở B.
- `expected/{structure,check,paper,grading,solver}/`: giá trị do mã ở B trả, không tính lại.
  `structure/` giữ cả `checkFingerprint` (bản sửa đổi danh mục và hồ sơ ghim bằng 1); điểm `linear` trong `grading/` dùng mốc 1200 cố định.

## Các lần ghi lại

- 2026-12-07, UNI-3061 (uniworkos 1744, bỏ điểm khỏi ngân hàng câu hỏi; điểm nằm ở biểu điểm của bài). `productSha256` là
  cây `src/main` lúc ghi. Bài dựng từ cấu trúc đóng băng nhận biểu điểm như backfill `V202612071001__ExamScoringBackfill`.
  Các khác biệt được ghi lại, theo nhóm:
  - Số câu khả dụng tăng (`available`, `availableSets`): nguồn không còn lọc theo điểm câu.
  - Đổi mã lỗi hoặc thành PASS do nguồn rộng hơn: `POINTS_SHORTAGE` và `SUBJECT_QUOTA_INFEASIBLE` thành `CELL_SHORTAGE`
    hoặc hết lỗi (HSA, QDA, V-SAT Toán, HSA Toán theo môn).
  - Cảnh báo `SCORING_MISMATCH` cho câu mồi lệch điểm (`BASE-SP2E-DECOY-UNEVEN`, câu nhiều đáp án SP2E) nay lọt vào nguồn.
  - Bộ giải chọn câu khác: đề SP2E-structure, kết quả chấm SP2E-structure và lệch chỉ tiêu khối lớp của H-SCA Toán.
- 2026-12-08, UNI-3077 (bỏ quy tắc chấm khỏi câu hỏi: `scoringRule` câu nhiều đáp án, `scoringMethod`/`scoreTable` câu Đúng/Sai;
  bỏ kiểm tra `SCORING_MISMATCH`). `productSha256` là cây `src/main` lúc ghi. Chỉ `expected/check/` đổi:
  HSCA_SUBJECT_TOAN, SPT_MATH_2025, THPTQG_MATH_2025, VSAT_SUBJECT_TOAN mất cảnh báo `SCORING_MISMATCH` (nhóm POINTS thành PASS,
  `issueCount` giảm); mã `uuid-n` đánh lại theo thứ tự xuất hiện. `paper/`, `grading/`, `solver/` không đổi.
- 2026-12-08, UNI-3078 PR2 (gộp UNI-3077 chấm điểm theo bài, bỏ quy tắc chấm khỏi câu hỏi, UNI-1766 V-ACT Tiếng Anh ma trận).
  Chỉ `expected/grading/` đổi: `displayScore` không còn làm tròn 2 chữ số (giữ tối đa 10 chữ số lẻ của `ExactRational.toDecimal`),
  `gradingDetail` bỏ `scoringRule` của câu hỏi và mang `scoringMethod` của biểu điểm bài (Đúng/Sai `PER_STATEMENT`/`COUNT_TABLE`).
- 2026-12-08, UNI-1759 (bỏ mọi điều kiện mặc định trên các dòng của cấu trúc sửa từng dòng; migration
  `V202612081545__all_row_templates_no_default_conditions.sql`). `productSha256` là cây `src/main` lúc ghi.
  Chỉ `expected/structure/` và `expected/check/` đổi cho các mẫu có phần sửa từng dòng (HSA, QDA, BCA, THPTQG Văn, H-SCA Văn, V-SAT Văn):
  các dòng không còn `tagCodes`, `slots`, và `block.matrix` mặc định; nguồn câu khả dụng rộng hơn nên hết các lỗi thiếu nguồn theo nhãn/vị trí
  (`CELL_SHORTAGE`, `SLOT_SOURCE_SHORTAGE`) và bỏ `requirement` độ khó trên `THPTQG_LITERATURE_2025`/`HSCA_SUBJECT_VAN`.
  `paper/`, `grading/`, `solver/` không đổi.
