# Tài liệu gốc của UNI-3010

[Kế hoạch 1.3](../../plans/2026-12-03-van-hanh-pbi-24-26-cook.md) giao 24 task, 129 điểm. [Đặc tả](../../specs/2026-12-03-van-hanh-pbi-24-26.md) định nghĩa 18 tiêu chí nghiệp vụ; [CR-01](../../specs/2026-12-03-van-hanh-pbi-24-26-cr01.md) ghi thứ tự làm phần phụ thuộc Mac. [Thiết kế](../../design/van-hanh-pbi-24-26/README.md) bao quát 13 màn. Kết quả chạy thử hiện nay được ghi riêng ở [biên bản local](merged-local.md).

[Mục lục 26 PBI](../../references/pbi-01-26/index.md) và [manifest](../../references/pbi-01-26/manifest.json) lưu 20 tài liệu đính kèm riêng với 21 lượt gắn. Có thể mở [trang tra cứu](../../references/pbi-01-26/tra-cuu.html) và [mẫu thiết kế](../../design/van-hanh-pbi-24-26/mau-van-hanh.html) ở local. [Biên nhận SHA-256](plan-sources-on-develop.json) ghi đường dẫn và mã băm để kiểm bản bàn giao. Bản chụp yêu cầu phản ánh thời điểm 03/12; nó không phải danh sách tính năng đã triển khai.

Trong đặc tả, plan và thiết kế, ba liên kết vẫn dùng đường dẫn cũ `audit/api/AuditController.java`. Trên cây tích hợp, [AuditController](../../../backend/src/main/java/vn/unicom/thi360/audit/trace/AuditController.java) phục vụ danh sách và chi tiết; [AuditTraceController](../../../backend/src/main/java/vn/unicom/thi360/audit/trace/AuditTraceController.java) phục vụ chuỗi. Bản gốc được giữ nguyên để đối chiếu mã băm đã ghi khi duyệt.
