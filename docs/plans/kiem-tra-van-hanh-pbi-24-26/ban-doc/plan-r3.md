# UNI-3010 · Kế hoạch 1.2 · Vòng 3, đối chiếu cuối

**P2-1 đã đóng ở cấp kế hoạch.** Khi grant A hết hạn và grant B còn hiệu lực nhưng cho đường thi khác, phép thử nay chỉ đạt nếu học viên mở được đúng B bằng lựa chọn do GET trả. Ba điểm P2-2/3/4 cũng đã đóng. **Còn 0 blocking · 1 should-fix · 0 minor · 0 needs-human.** Điểm nên sửa P3-1 nằm ngay ở thẻ danh mục khi không còn grant để bắt đầu. G2 và G3 chưa được duyệt trong biên bản này.

Đối tượng: [kế hoạch bất biến](../snapshots/r3/plan.md), [spec 1.1.1](../snapshots/r3/spec.md), [design](../snapshots/r3/design.md), [DAG](../snapshots/r3/pipeline.json), [sổ hồi quy](../snapshots/r3/impact.md); mốc so sánh là [phát hiện R2](plan-r2.md) và [giải trình](../doi-chieu-r2.md). P/S/D/I bên dưới lần lượt chỉ dòng của plan/spec/design/impact trong snapshot. Đối chiếu mã tĩnh tại checkout UNI-3010 theo [hồ sơ dự án](../project-profile.md); không chạy sản phẩm. Các ca kiểm mô tả bên dưới là **điều kiện nghiệm thu được giao**, chưa phải kết quả chạy.

## P2-1 · Từ thẻ bài đến lượt thực sự được mở

| Điểm kiểm | Bằng chứng và kết luận |
|---|---|
| Vì sao ca cũ lọt | Trong checkout, danh mục chỉ xét số lượt và thứ tự: `ExamAccessReadRepository.java:129–132`, `MyExamsService.java:350–356`. GET ở `AttemptController.java:44–47` gọi `describe`: SQL lấy dòng đầu còn lượt theo seq (`EntitlementDescriptionQuery.java:24–34`); `AttemptPrepareService.java:132,140–142,158,181` lấy cấu trúc, nguồn và lựa chọn từ đó. Khi POST, `AttemptStartService.java:396–412,419–430` ưu tiên lượt còn mở, rồi giải lựa chọn trước và sau reserve; `EntitlementPortImpl.java:78–84` kiểm replay, khóa lấy một grant. `AttemptPathResolver.java:160–168` đòi mã thuộc đường được phép. Nếu chỉ sửa reserve và cho test gửi sẵn B thì chưa chứng minh GET từng đưa ra B. |
| Nguồn hạn và grant được chọn | S43, S81, S90; P541–545, P568. PURCHASE gồm cả đơn FREE: không hạn bắt đầu. CLASS chuẩn tra đúng lần giao, còn kiểm lượt/thu hồi; `ClassExamAssignment.java:24–85` không có mốc hạn bắt đầu. CLASS có hạn cần ID, mốc và phiên bản từ miền giao; thiếu/sai nguồn thì bỏ grant, không suy vô hạn. COMPENSATION theo lượt bù → usage → grant gốc. Cùng một quy tắc lấy ứng viên đủ điều kiện tại giờ máy chủ, FIFO theo seq rồi ID, dùng cho danh mục, describe/GET và reserve/POST. Nếu chưa có producer hạn lớp thật, chỉ thử bằng adapter có nhãn; đường thật vẫn đóng. |
| Kết quả quan sát qua hai request | P543–545, P555, P575. Với A chỉ cho đường A nhưng hết hạn, B chỉ cho đường B và còn hạn: danh mục cho mở; GET chỉ trả B cùng dấu gắn với chủ, entitlement, grant và tập lựa chọn. Đếm usage/attempt trước và sau GET phải bằng nhau. POST gửi **chính lựa chọn và dấu vừa đọc**, kiểm lại dưới khóa; hai POST cùng khóa chỉ có một usage và một lượt của B. Đổi hạn/quyền làm mất hiệu lực giữa GET–POST: buộc tải lại hoặc trả lỗi quyền theo hợp đồng, không chuyển sang grant khác và không ghi usage. Client cũ không có dấu chỉ đi tiếp khi xác định an toàn; giữ luồng một nguồn vô hạn. |
| Web và hai app | Web lấy lựa chọn trong phản hồi rồi gửi lại ở `prepare-view.tsx:188–201,253`; Android dựng preChoice từ phản hồi ở `PrepareViewModel.kt:263–271`; iOS đưa preChoice vào request ở `PrepareAPI.swift:123–135`. P545, P549, P575 giao EXAM sửa cả ba ngay lần đổi ABI, chạy web qua trang chuẩn bị thật và kiểm giải mã/tải lại cho hai app. DAG ghi G-ABI-MAC ở EXAM; không chờ tới task màn hình W5 mới đổi client. |
| Bàn giao EXAM → FLOW và đường cũ | P538, P555, P568 giữ lượt đang mở trước khi xét giữ chỗ mới; bảo toàn lịch sử và mức xem theo S43, D134. DAG và P91/93, P648–650 giao EXAM W2 làm hạn gốc, FLOW W3 phụ thuộc cứng EXAM, đưa hạn điều chỉnh vào cùng bộ chọn cho cả ba nơi. P669, P675 yêu cầu đo lại danh mục → GET → POST ở hạn cũ, trong khoảng gia hạn và tại hạn mới; 47h59 không đổi, đủ 48h cộng một lần dù replay. Có đối chứng grant đã hết hạn trước sự cố, mua/lớp chuẩn vô hạn, bù, nguồn thiếu, lượt đang làm và lịch sử. Ca mua thêm khi grant đầu còn dùng được giữ FIFO; thẻ mua thêm khi cả hai đã dùng hết có điểm riêng bên dưới. |

## P3-1 · should-fix · Giữ thông tin thẻ mua thêm khi cả hai grant mua đều hết lượt

**Test-impact / edge-case-hunter.** P543 ràng preview theo grant hợp lệ, nhưng không phân biệt *thông tin thẻ khi hết lượt* với *lựa chọn cho phép mở*. P575 chỉ thử mua thêm khi grant đầu vẫn hợp lệ. Hiện tại, `MyExamsService.java:184,217–221,345–356` dùng grant mua mới nhất để tính khoảng số câu/phút trên thẻ khi không grant nào còn lượt. Đây là hành vi có kiểm trực tiếp: `MyExamsApiIT.rangeIsOverTheGrantsWithUsableAttemptsOnly` (dòng 273–295) dùng hết A rồi B, thẻ vẫn phải hiện **50 câu, 75 phút** của B. Trái lại, khi A và B đều còn lượt, test kế tiếp (299–316) đòi hiển thị **48 câu, 60 phút** của A.

Nếu dùng đầu ra rỗng của bộ chọn bắt đầu làm dữ liệu hiển thị cho mọi thẻ, có thể mất thông tin mua thêm dù toàn bộ ca mở lượt mới ở P575 đạt. **Đề nghị:** ghi ngoại lệ chỉ dành cho hiển thị thẻ mua đã hết lượt trong EXAM/AC-1, dẫn test trên tại I26; kiểm thẻ còn số câu/phút của B nhưng số lượt bằng 0, không cho mở mới, không có usage mới. Không dùng grant cuối làm lựa chọn GET để bắt đầu, không áp ngoại lệ này cho quyền lớp thiếu hạn. Điểm này không bác kết luận cho P2-1: nó xảy ra khi tập grant đủ điều kiện **rỗng**, còn ca chặn ban đầu có B đủ điều kiện.

## Ba sửa đổi đi kèm

| ID R2 | Kết quả kiểm nhanh |
|---|---|
| P2-2 · resolved | P498, P511, P522; I23–24. MONEY nhận hai IT gói và `orders-refund.spec.ts` trong cùng lần đổi API. Có căn cứ miền, kiểm thu hồi đủ môn, tiếp tục lượt đang làm, hai lần bấm chỉ một quyết định/lệnh; chỉ tick ô và điền lý do không được chi. |
| P2-3 · resolved | P87 và DAG đều ghi POLICY nguy cơ cao. I15 dẫn POLICY/AC-1; P390 giao ba IT phiên hiện có và IT tương thích: cùng họ phiên vẫn đọc cũ được, ghi hỗ trợ bị chặn, token xoay/thu hồi/logout có hiệu lực. Ca đỏ cần có đường đọc thành công, không thể đạt nhờ đăng nhập hỏng. |
| P2-4 · resolved | I55 có cả JOURNAL và QA, dẫn JOURNAL/AC-2/3 và QA/AC-2. P1064, P1069 phân log màn đích cho JOURNAL, log thao tác từ màn nguồn, Back và focus cho QA sau ghép. DAG không thêm phụ thuộc giữa DESK và JOURNAL. |

## Toàn vẹn tài liệu

Đo SHA-256 độc lập trước và sau lượt đọc. Ở mỗi dòng dưới đây, hai lần đo **giống nhau**; cả bảy tệp được kê trong READY đều khớp giá trị khai báo ở cả hai lần.

| Tệp | SHA-256 trước = SHA-256 sau |
|---|---|
| Snapshot r3/plan.md | `b5eec2d6e00bbfd3324765d0cdb071755f29cf481605ab60108c94c16df8b20a` |
| Canonical .tmp-uniai/UNI-3010/docs/plans/2026-12-03-van-hanh-pbi-24-26.md | `b5eec2d6e00bbfd3324765d0cdb071755f29cf481605ab60108c94c16df8b20a` |
| r3/READY.json | `e825444a0657ddbfe246ca662fe6f8b011bcd687f83f2e5245b5be8f35a2fba5` |
| r3/spec.md | `5dc44e16f549bba1596fd473f7d6c5370a7ea187df952519022aa6964021f941` |
| r3/design.md | `91418f951c183a21431d9cf81880133e7fbbb40eaa150ec02f3131872cdf04d4` |
| r3/impact.md | `ffa7092b472bc4e38f291540fd47c1c75ae0ed6dc04a4f56619182aed24b9b7b` |
| r3/pipeline.json | `5b9b912efbf0c2dfcf335eca0458f648711ed5a96221d20c6e6d7bb77ce7cb60` |
| r3/verify.json | `cd3dd527f934c957897615ba0b07ab77528895984d4a3bf91ab911f160fa53c2` |
| r3/plan-lint.json | `66be9b31493ed93f0a27c6c04acab019bc9ff50a1644ee24e1c904faf5f9166c` |

Kết thúc vòng delta. Tác giả có thể bổ sung ca đã có hoặc ghi lý do hoãn P3-1 khi trình người duyệt; không cần mở vòng rà toàn văn.
