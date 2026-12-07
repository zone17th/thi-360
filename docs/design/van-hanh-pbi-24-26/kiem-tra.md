# Hồ sơ kiểm tra trước khi duyệt · UNI-3010

**Phạm vi:** hồ sơ nguồn, đặc tả và thiết kế. Chưa nghiệm thu một tính năng triển khai trên máy chủ. [Đặc tả](../../specs/2026-12-03-van-hanh-pbi-24-26.md) · [Thiết kế](README.md) · [Dữ liệu nguồn và mã kiểm](../../references/pbi-01-26/manifest.json).

| Kiểm gì | Bằng chứng |
|---|---|
| Danh mục và nội dung nguồn | 26 tiêu đề và mô tả task khớp giữa bảng và chi tiết sau chuẩn hóa khoảng trắng; 21 lần gắn → 20 UniNote riêng. Bản tra cứu chứa 26 AC nguyên văn, 87 ý tóm tắt UniNote và 193 bảng, gồm các ô gộp. Đã kiểm SHA-256 của 47 tệp nguồn và 22 tệp đầu ra. |
| Đọc ngoại tuyến | Chromium mở trực tiếp HTML khi ngắt mạng: tìm “hoan tien” ra PBI-08, lọc “Vận hành” trả 3 PBI, liên kết nội trang đi đến đúng PBI; 193 bảng còn trong tài liệu ở khung 390 px. Không yêu cầu HTTP(S). |
| Bản mẫu | Hàng chờ và chi tiết phiếu, giao dịch đối soát, quyền xem, hỗ trợ học viên được minh họa bằng dữ liệu giả. Sau sửa: Web có 4 dòng tiền xác nhận, Ứng dụng 0 dòng; TT-2401 tìm trực tiếp 1 sự kiện; TT-2501 dẫn một hồ sơ khác có cạnh bị giới hạn. Mẫu không thực hiện giao dịch hoặc chứng minh phân quyền API. |
| Đọc độc lập vòng 1 | Hai reviewer Codex, 15 phát hiện: 4 mức chặn, 10 cần sửa, 1 nhỏ (một số cùng chủ đề). Các trường hợp chính: cấp lại sau hoàn một phần, hoàn trùng qua hai phiếu, kênh và hạn xử lý, sửa điểm công bố, tệp nhạy cảm, số liệu theo ngày, mẫu mua qua app và vết nhật ký. |

**Vòng 2 · Codex GPT-6.2 Astra, phiên Orca độc lập, effort high:** đã xác minh SHA của 3 tệp khóa và 15/15 phát hiện vòng 1; 0 điểm chặn, 2 điểm nên sửa, 1 góp ý câu chữ. **Bản 1.1.1** đã xử lý cả ba: tách mốc ghi nhận lệnh hoàn khỏi chứng từ ghi Có; bổ sung ví dụ thu dư/hoàn dư chạy được; nêu bốn điểm kiểm quyền xuất và cấm các cột riêng tư.

**Kiểm cuối:** 9 yêu cầu ↔ 18 AC; 47 hash nguồn, 22 hash đầu ra tra cứu; các liên kết và neo spec/design được kiểm đều có đích. Trên Chromium ngắt mạng, thu dư +120.000 ₫ ngày 2 không thêm người/đơn; hoàn dư ngày 3 cho ròng −120.000 ₫; cả kỳ thực thu/hoàn/ròng = 240.000/120.000/120.000 ₫. Đối chiếu được trên thẻ, bảng và xem trước CSV. Sáu bề mặt mẫu không tràn trang ở 320 px. Đường hoàn 00/06 được đối chiếu ở cấp tài liệu (điều kiện giao dịch §6c, thương mại §9.4 và AC-6); chưa xác nhận tiền về thì đồng hồ vẫn chạy, tới hạn chuyển đối soát. Không gọi cổng thật, không chứng nhận phân quyền máy chủ, app native hoặc một giao dịch thực tế.

**Trạng thái:** sẵn sàng trình G1; cần người dùng duyệt.
