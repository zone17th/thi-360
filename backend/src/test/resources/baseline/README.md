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
