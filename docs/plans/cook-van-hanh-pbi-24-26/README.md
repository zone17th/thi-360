# Biên nhận plan cook 1.3 · UNI-3010

Bản trình duyệt: [kế hoạch 1.3](../2026-12-03-van-hanh-pbi-24-26-cook.md), [chỉ dẫn CR-01](../../specs/2026-12-03-van-hanh-pbi-24-26-cr01.md) và [phụ lục EXAM/AC-1](../kiem-tra-van-hanh-pbi-24-26/doi-chieu-r3.md). [Bản 1.2 và review R1–R3](../kiem-tra-van-hanh-pbi-24-26/README.md) được giữ nguyên để đối chiếu. Chưa mở G2 hoặc G3.

24 task, 7 wave, 129 điểm. G-MAC chuyển từ điều kiện bắt đầu thành điều kiện bàn giao của IOS; G-ABI-MAC giữ nguyên với từng lần nhập thay hợp đồng. Cả hai kênh Android/iOS và các ca nghiệm thu chéo vẫn thuộc phạm vi. [Profile Windows](windows-cache.ps1) đặt nơi tải thư viện trên D: cho shell của từng lane.

**Đã đủ điều kiện trình người dùng duyệt G2.** SHA-256 plan: `5b713ab668942b1070cb4bc622be62c0693f5fb60e09eb99e8b0dfa1065407f3`. Strict lint đạt 0 lỗi, 0 cảnh báo; [DAG 1.3](pipeline.json) giữ nguyên mọi cạnh giữa các task, 72 tiêu chí cục bộ và 56 hàng hồi quy. Đường găng: ACCESS → MONEY → FLOW → CLIENT → DESK → ROLL → QA.

[Delta R1](cr01-r1.md): không có blocking/needs-human; 2 should-fix, 1 minor. [Delta R2](cr01-r2.md) đã xác nhận cả 3 điểm được xử lý: Robolectric/JVM con dùng cache Maven trên D:, cache Gradle sẵn ở D: được giữ, phiếu QA chỉ chạy trọn bộ CI trên PR cuối theo D-161. Kết quả này chứng nhận hồ sơ và cấu hình; chưa chạy các tính năng sản phẩm.

Phép thử môi trường riêng sau review: Gradle 9.9.2 `--offline` chạy 1/1 ca với chính resolver Robolectric 4.18.1 trong JVM test, không có `~/.m2/settings.xml`; resolver trả về `D:\dev-cache\m2\repository`. Dùng JAR đã có, không tải thư viện.
