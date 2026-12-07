# Phụ lục nghiệm thu EXAM/AC-1 · P3-1

Phụ lục này đi cùng kế hoạch 1.2 khi trình G2 và khi giao EXAM-I1 cho đội triển khai. R3 xác nhận không còn điểm chặn và đề nghị bảo toàn **thông tin thẻ bài đã mua khi hết lượt**. Bổ sung này do tác giả lập sau vòng độc lập cuối, không thay đổi SHA tệp kế hoạch reviewer đã đọc.

| Trạng thái trong bộ dữ liệu chuẩn | Thẻ Bài thi của tôi | Chuẩn bị và mở lượt |
|---|---|---|
| Hai lần mua A, B đều còn lượt; A đến trước | Theo A: 48 câu, 60 phút trong bộ dữ liệu thử | GET/POST dùng A theo thứ tự đã chốt ở EXAM. |
| A và B đều đã dùng hết lượt | Vẫn hiện thông tin lần mua mới nhất B: **50 câu, 75 phút**, số lượt còn lại 0 | Không có grant đủ điều kiện mở mới; không hiển thị lựa chọn bắt đầu dựa vào B, không tạo thêm usage/attempt. |
| Nguồn lớp thiếu bằng chứng thời hạn | Không áp dụng quy tắc hiển thị của lần mua gần nhất để suy quyền lớp | Giữ nguyên kiểm nguồn/giới hạn quyền trong EXAM và FLOW; không tạo usage. |

EXAM giữ riêng phép chọn **thông tin hiển thị thẻ** và phép chọn **grant đủ điều kiện bắt đầu**. Luồng tiếp tục lượt đang mở/lịch sử giữ nguyên. Khi triển khai, từ `backend/` chạy `./mvnw -B -ntp -Dit.test=MyExamsApiIT,AttemptPrepareStartEligibleGrantIT verify`. Giữ ca có sẵn `MyExamsApiIT.rangeIsOverTheGrantsWithUsableAttemptsOnly` và ca hai grant còn sử dụng được; bổ sung cùng fixture ở biên GET/POST, kiểm số lượt 0, thông tin B và số dòng usage/attempt không đổi. QA chạy lại trên SHA cuối. Đây là tiêu chí của kế hoạch, chưa phải kết quả chạy sản phẩm.

Nguồn đã đối chiếu ở baseline: `commerce/entitlement/access/application/MyExamsService.java` (rangeGrant); `backend/src/test/java/vn/unicom/thi360/commerce/entitlement/access/MyExamsApiIT.java` (các ca quanh dòng 273–316).
