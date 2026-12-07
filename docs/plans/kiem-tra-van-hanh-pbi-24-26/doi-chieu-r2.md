# Đối chiếu R2 của tác giả · kế hoạch 1.2

| ID | Thay đổi và phép kiểm để đối chiếu |
|---|---|
| P2-1 · blocking | EXAM giữ bộ chọn grant cho Bài thi của tôi, describe/GET prepare và reserve/POST. FLOW áp hạn mới cho cả điểm đọc lẫn ghi. Phép thử nối chuỗi danh mục → GET (không giữ chỗ) → dùng option đúng mà GET trả → POST dưới khóa, cho hai grant A/B khác đường thi; đổi quyền/hạn giữa hai bước phải từ chối/tải lại, không ghi usage. Ca bổ sung giữ đường tiếp tục và case mua thêm còn tương thích, API mobile có bước G-ABI-MAC. |
| P2-2 · should-fix | MONEY sở hữu caller ngoài refund/admin: BundleRefundIT, BundleAccessIT và orders-refund.spec.ts; cùng helper căn cứ miền, chạy trong lần nhập, giữ assertion quyền từng môn/lượt đang chạy, double click và ca không căn cứ. Kiểm MONEY-I2/I3. |
| P2-3 · should-fix | POLICY mức high trong C1 và DAG; thêm POLICY-I3. AuthFlowIT/MobileAuthIT/MobileSessionRevocationIT và LegacySessionChannelCompatibilityIT kiểm trên cùng họ phiên cũ: đọc cũ được, ghi hỗ trợ không được, xoay/thu hồi/logout đúng hiệu lực. Có red-first cho hành vi kênh; 56 dòng hồi quy, vẫn 72 AC cục bộ. |
| P2-4 · minor | JOURNAL-I2 phân người giữ bằng chứng, có cả JOURNAL/AC-2/3 và QA/AC-2 để tìm log bấm thực hai chiều và Back. Không thêm cạnh chờ giữa hai màn. |
