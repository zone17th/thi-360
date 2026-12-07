# Nghiệm thu vận hành UNI-3010 — kết quả local trước PR

[Biên bản mobile](pr399/mobile-scope.json): Android đạt 23 ca JVM và 7 ca thiết bị trên phần thay đổi. Chín ca hỗ trợ cần tài khoản và máy chủ riêng không được tính vào lượt emulator chung. Bộ chọn iOS đã được đối chiếu để năm mẫu kết quả thi không kích hoạt toàn bộ XCTest.

**Bổ sung cho PR #399.** [37 ca backend từng lỗi và 5 ca Chromium hoàn tiền](pr399/scoped-results.json) đều đã đạt trên CI; job hoàn tiền dùng cơ sở dữ liệu riêng và kiểm đúng số ca. [Ảnh gốc hàng chờ/đơn/lượt](pr399/queue-order-attempt-before.zip) ghi nhận nhãn BCA tràn ở 320 px; [ảnh và số đo sau sửa](pr399/attempt-after.zip) xác nhận nhãn xuống hai dòng, nội dung vừa 305 px, và focus quay về đúng câu. [Nhật ký/truy vết](pr399/journal-trace.zip) giữ bộ lọc và dòng nguồn ở cả hai kích thước. [Bản ghi Orca của bộ lọc Nhật ký](pr399/journal-filter-speech.zip) xác nhận hai giá trị và trạng thái được chọn. Các bằng chứng này độc lập với màn trong Duo.

**[PR #399 vào develop](https://github.com/UNIAI-TEAM/thi-360/pull/399).** [Hai ca biên nhận trên bản iPhone đã ký](pr399-signed-receipts.json) đều đạt. Chủ phiếu đọc được PDF/PNG, tài khoản khác bị từ chối; biên nhận mới tạo trên web khớp đúng chín trường khi đọc trên Android rồi iPhone. Đã lưu hai XCResult gốc và trả hai fixture. Màn trong Duo vẫn chưa có kết quả; không dùng ảnh màn ngoài để nghiệm thu.

**22/24 task đạt trong phạm vi triển khai.** Còn iOS và nghiệm thu QA cuối. [Diễn tập quay lui cục bộ đã đạt](roll-local-acceptance.json); chưa phê duyệt quay lui hoặc mở ghi trên production. iOS W5 đạt 7/7: Back trên iPhone/iPad, chọn và gỡ PDF trên iPhone, [chọn và gỡ PDF trên iPad](ios-current-tablet-live.json), [biên nhận và hai tệp trên iPhone](ios-current-phone-live.json), [quay về đúng đơn, lịch sử và kết quả trên Duo](ios-current-duo-origin-live.json), [chọn và gỡ PDF trên Duo](ios-current-duo-picker-live.json). [Bản kiểm Duo mới](ios-duo-visible-text.json) đã chạy trên máy đã ký; [VoiceOver tiếng Việt và Anh đều đạt](ios-current-incoming-voiceover.json); [biên nhận chung web → Android → iPhone đã đạt](current-three-client-receipt.json); còn nghiệm thu ảnh màn trong Duo.

**Sau thay đổi giờ liên kết NK-03:** C4 và toàn bộ lớp hồi quy Maven ghi trong plan đã chạy trên cây `71199f6c3f382cb74ab2927af4cf83ee6dc6a09d`. Các kết quả web và native giữ SHA của từng biên nhận.

**Sau thay đổi fixture VH:** C4 và toàn bộ lớp hồi quy Maven ghi trong plan đã chạy trên cây `2f841b634189ed2c721fb338ca698bd33d049248`. Các kết quả web và native giữ SHA của từng biên nhận.
**QA/AC-3 · Kiểm kê Playwright trước PR.** [Sau thay đổi màn bài ôn](exam-review-inventory.json): 539 ca đăng ký trên develop và 566 trên bản tích hợp, chỉ liệt kê bốn tệp kiểm có thay đổi.


**Sau thay đổi VH-01:** C4 và toàn bộ lớp hồi quy Maven ghi trong plan đã chạy trên cây `9448a65703988686ec8421ddf1729e4b5ae57c3e`. Các kết quả web và native giữ SHA của từng biên nhận.

**Sau thay đổi tiêu đề HT-01:** C4 và toàn bộ lớp hồi quy Maven ghi trong plan đã chạy trên cây `146df1fa842d6431ca421bc05c193857c7489885`. Các kết quả web và native giữ SHA của từng biên nhận.

**C4: 29 bộ / 124 ca đạt, không lỗi hoặc bỏ qua.** [18 tiêu chí, lệnh và số ca](c4/backend-c4.json) · [JUnit theo phương thức](c4/junit.zip). Backend `2da89dad3964c10a48fb225bb74b577c3f10a4e8`. Các tiêu chí có thể chung bộ test.

| Tiêu chí | Hành vi theo C4 | Backend tại cây trên |
|---|---|---:|
| R-1 / AC-1 | Mất mạng trước/sau ghi, cùng ID từ hai thiết bị | 2 đạt |
| R-1 / AC-2 | Sai chủ = mã không tồn tại; quyền lớp, SCORE và ảnh nguồn | 2 đạt |
| R-2 / AC-3 | Cổng riêng mỗi kênh, bộ chọn hệ điều hành, 3×10 MiB, chữ ký/đuôi sai | 6 đạt |
| R-2 / AC-4 | Tin/tệp công khai và nội bộ; 24 giờ, 90 ngày, phiếu mở/đóng, xóa chủ, giữ rồi bỏ giữ | 14 đạt |
| R-3 / AC-5 | Nhận đồng thời, hai phiếu cùng sự cố; thu hồi scope giữa hai request | 1 đạt |
| R-3 / AC-6 | Lịch có lễ, ngưỡng 48/72 giờ, email và SLA phiếu, bằng chứng ghi Có; ngoại lệ sau xóa | 4 đạt |
| R-4 / AC-7 | Hai người + worker; chặn cấp lại sau hoàn chính một phần, giữ quyền đã cấp, hoàn dư không chặn cấp chính | 1 đạt |
| R-4 / AC-8 | Một căn cứ 30.000 xuyên tác nhân/phiếu; lần mới 90.000; UNKNOWN và chi tay | 1 đạt |
| R-5 / AC-9 | Đóng lỗi có SYSTEM_FAULT rồi +1 một lần; STARTING chưa mở nhả chỗ | 2 đạt |
| R-5 / AC-10 | Retry, mở tự luận, sửa điểm tự động cần người duyệt khác; ràng phiên bản; AI có/thiếu nguồn | 5 đạt |
| R-6 / AC-11 | Ngày mua, ngày cấp, chính/dư, phân loại muộn, M1/M2 và đảo 09 cùng mốc | 6 đạt |
| R-6 / AC-12 | FULL khác phần; điểm 0 khác chưa chấm; MAPID, mẫu, AI và phiếu/sự cố | 14 đạt |
| R-7 / AC-13 | Filter nháp khác đã áp dụng; số và dòng bất biến khi chuyển trang, xem sâu hoặc tải | 7 đạt |
| R-7 / AC-14 | Hai quyền bắt buộc, quyền chi tiết riêng; gate lúc tạo/chạy/READY/mỗi lần tải; 24 giờ | 11 đạt |
| R-8 / AC-15 | Sự kiện trực tiếp, before/after tại thời điểm đó, tác nhân và archive | 40 đạt |
| R-8 / AC-16 | Không chép bí mật/nonce/tệp; phân biệt dữ liệu cũ được phép; tra theo phạm vi | 5 đạt |
| R-9 / AC-17 | Hai giao dịch độc lập; lượt về đúng lần cấp, phiên bản/snapshot bất biến | 4 đạt |
| R-9 / AC-18 | Kiểm quyền theo từng cạnh ở cả hai chiều, bốn trạng thái tách riêng | 3 đạt |

Mỗi hàng chỉ xác nhận các phương thức được nêu trong chỉ mục. AC-9 trong C4 có hai ca từ chối khi thiếu căn cứ. [Bốn phép kiểm bổ sung](c4/fault-branches.json) trên cùng cây: đóng lỗi có căn cứ, cấp bù một lần, phát lại và nhả chỗ khi chưa mở đề. Bốn ca này không nằm trong tổng C4. AC-1/3 còn ca trên hai app thật. AC-10 có [hai nhánh duyệt/bác điểm](score-review-decisions.json); AC-11/13 có [bộ lọc nháp, đối chiếu, CSV và hết hiệu lực của M1 sau M2](retained-report-cuts.json).

**Luồng giao nhau.** [Duyệt điểm](grade-on-develop.json) có hai tài khoản và hai lượt đúng phiên bản; [đơn/lượt ↔ Nhật ký](desk-on-develop.json) về đúng hàng; [thu hồi quyền](journal-access-on-develop.json) được kiểm trên phiên đang mở. [Giao thức native](local-evidence/native-peer-rehearsal.json) chạy với hai peer trên Windows; không phải hai app thật. [Quay lui](roll-on-develop.json) và [đối soát PSP](psp-reconciliation-on-develop.json) còn giữ đóng với JAR cũ. Với các lượt này, dùng SHA của chính biên nhận.

**Hồi quy và giao diện.** [Bảng 56 dòng](impact-checks.md) · [đối chiếu có cấu trúc](impact-checks.json). Dưới đây là chứng cứ chức năng của 13 màn. Chưa ký trọn bộ hình ảnh, mức chữ, lỗi/tải/rỗng và công nghệ hỗ trợ trên cây cuối.

| Màn | Bằng chứng và giới hạn |
|---|---|
| HT-01 | [Chromium](ui-observations.json): A/B, danh sách và liên hệ khi kênh đóng. [Lọc trước phân trang, xóa lọc và trở về đúng dòng ở 320/1280 px](learner-ticket-filter.json). [Tải chậm, lỗi 503 và thử lại bằng bàn phím với API thật ở 320/1280 px](learner-read-recovery.json). [Tiêu đề tin đầu với hạn hiển thị và danh sách ngoại tuyến](learner-opening-title.json).  [Thẻ, biểu mẫu, bàn phím và lời đọc](learner-card-form-speech.json). |
| HT-02 | [Chromium và đọc màn hình](ui-observations.json): lỗi bắt buộc, gửi và khôi phục. [Tải/lỗi trạng thái kênh, thử lại bằng bàn phím và mở liên hệ công khai](learner-intake-recovery.json).  [Thẻ, biểu mẫu, bàn phím và lời đọc](learner-card-form-speech.json). [iPhone: kênh đóng/mở, chọn PDF, gỡ đúng tệp rồi gửi](ios-phone-picker.json). |
| HT-03 | [Web → Android](web-android-on-develop.json): cùng tin, hai tệp và sai chủ. [Tải chậm, lỗi 503 và thử lại bằng bàn phím với API thật ở 320/1280 px](learner-read-recovery.json).  [Thẻ, biểu mẫu, bàn phím và lời đọc](learner-card-form-speech.json). [Cùng phiếu do web tạo trên hai app](web-android-ios-receipt.json); [phiếu độc lập tạo qua API và kiểm A/B trên iPhone](ios-api-seeded-receipt.json). |
| VH-01 | [Ngữ cảnh hàng chờ](desk-on-develop.json); danh sách lọc phục hồi sau Back.  [Thứ tự, trang tiếp, Xóa lọc và focus](desk-queue-activity.json).  [Hàng chờ, trạng thái và phạm vi sự cố](desk-card-details.json). |
| VH-02 | [Trình duyệt bàn tiếp nhận](incident-browser.json): trong cùng fixture có ca tranh nhận, chuyển hàng và ghi chú.  [Hàng chờ, trạng thái và phạm vi sự cố](desk-card-details.json). |
| VH-03 | [Hai phiếu thuộc hai người học](incident-browser.json), link/unlink có lý do; ảnh 320 px và kiểm phạm vi thuộc chính lượt này. [Gỡ phiếu cuối: người tạo thấy rỗng, người cùng nhóm mất quyền với sự cố đang mở](last-incident-removal.json).  [Hàng chờ, trạng thái và phạm vi sự cố](desk-card-details.json). |
| VH-04 | [Đơn/lượt](desk-on-develop.json) quay lại đúng phiếu và hàng. [Từ phiếu tới đúng mục tự luận](desk-essay-navigation.json) qua lượt đã nộp, quay lại đúng hàng ở 320/1280 px. [Duyệt hiệu chỉnh điểm](score-review-decisions.json) là ca độc lập. |
| BC-01 | [Chromium 320/1280](ui-observations.json): báo cáo thật ở hai độ rộng. [Mở lại và sửa nháp trên hai mốc cùng kỳ](retained-report-cuts.json).  [Nhóm, bảng/thẻ, đối chiếu và nhật ký trực tiếp](report-journal-layout.json).  [320 px](report-layout/BC-01-320.png) · [1280 px](report-layout/BC-01-1280.png).  [Mất nguồn AI, chuyển nhóm và đọc lại mốc cũ](board-ai-source-switch.json).  [Mốc dữ liệu từng nguồn trên màn và trong bản mô tả CSV](report-source-cuts.json). |
| BC-02 | [Chromium](ui-observations.json): xem sâu ở đúng snapshot. [Đối chiếu ròng và trả focus đúng chỉ số](retained-report-cuts.json).  [Nhóm, bảng/thẻ, đối chiếu và nhật ký trực tiếp](report-journal-layout.json).  [320 px](report-layout/BC-02-320.png) · [1280 px](report-layout/BC-02-1280.png).  [Mốc dữ liệu từng nguồn trên màn và trong bản mô tả CSV](report-source-cuts.json). |
| BC-03 | [Chromium](ui-observations.json): hộp thoại xuất, CSV/nội dung và người khác bị từ chối. [CSV và bản mô tả của M1/M2](retained-report-cuts.json). [Bộ lọc và mốc nguồn trong bản mô tả chi tiết tiền và phiếu](detail-export-cuts.json). [Phạm vi đã áp dụng, mức dữ liệu, giờ Việt Nam và bàn phím ở 320/1280 px](export-preview-scope.json).  [Nhóm, bảng/thẻ, đối chiếu và nhật ký trực tiếp](report-journal-layout.json).  [320 px](report-layout/BC-03-320.png) · [1280 px](report-layout/BC-03-1280.png).  Chưa xác minh bằng NVDA: phép kiểm chuẩn Windows nhận đúng focus nhưng không ghi nhận lời đọc trên desktop tách riêng.  [Mốc dữ liệu từng nguồn trên màn và trong bản mô tả CSV](report-source-cuts.json). |
| NK-01 | [Tra cứu và bộ lọc](desk-on-develop.json); [kết quả rỗng thật, Escape về đúng hàng ở 320/1280 px](journal-receipt-states.json); [rút quyền khi đang mở](journal-access-on-develop.json).  [Nhóm, bảng/thẻ, đối chiếu và nhật ký trực tiếp](report-journal-layout.json).  Orca đọc tên liên kết trên thẻ Firefox 500 px khi Tab tới và khi Escape quay lại. |
| NK-02 | [Biên nhận ở trang hai, hai phiên bản, ảnh tải/lỗi/đã tải](journal-receipt-states.json). Lỗi 503 được tiêm; thử lại đọc API thật. [Thu hồi quyền](journal-access-on-develop.json).  [Tải lại biên nhận từ API, Escape về đúng hàng hoặc thẻ ở trang 2](report-journal-layout.json); [320 px](journal-layout/journal-detail-320.png) · [1280 px](journal-layout/journal-detail-1280.png). |
| NK-03 | [Bốn trạng thái cạnh](journal-access-on-develop.json); đích bị thu hồi biến mất khi mở lại.  [Thẻ quan hệ, bàn phím, vi/en trên hai kích thước](trace-card-states.json).  [Giờ của biên nhận liên kết và các nhánh không có giờ](trace-receipt-time.json). |

**Còn phải thực hiện.** Xem số ca W5 đã đạt ở đầu báo cáo. Kiểm VoiceOver tiếng Việt/Anh trên bản sửa tệp đính kèm, màn trong Duo và biên nhận dùng chung web → Android → iOS. Còn đối chiếu trợ năng các màn theo C5 và CI trên đầu PR. Diễn tập quay lui cục bộ đã đạt.

[Kiểm chất lượng packet](qa-gate-status.json): công cụ chính thức từ chối packet sớm do chưa review và chưa đủ ba AC của QA. Bản đối chứng bỏ SHA và log cũng bị từ chối đúng hai trường. Chưa ký thay G4.

**Phiếu Hỗ trợ → hoàn tiền.** [Ca đỏ, lượt sau sửa và đối chiếu DB](money-source.json): hai nhân viên đi từ hai phiếu tới cùng đơn. Mất phản hồi rồi gửi lại vẫn chỉ có một lệnh hoàn 30.000 ₫, còn 90.000 ₫; DB lưu cả hai phiếu. Cây của lượt này tách riêng khỏi lượt C4 phía trên.

**Quay lui và mất phản hồi.** [Công bố sau khi mất phản hồi](grade-lost-reply.json): mở lại và gửi lại giữ đúng hai mã công bố. [Khôi phục tệp đã thu hồi](roll-erasure.json): hai bản ghi thu hồi và việc xóa còn chờ được giữ, byte đã thu hồi không theo sang kho mới. Phép kiểm mặc định vẫn trượt ở JAR gốc vì nó không khởi động lạnh được dưới quyền chỉ đọc.

**P3-1.** [Thẻ Bài thi của tôi ở 320 px](purchase-card.json): cùng học viên, cùng quyền thi, hai lần mua. Khi còn hai lượt, thẻ hiện 48 câu/60 phút; khi cả hai lần mua hết lượt, thẻ chuyển sang 50 câu/75 phút và còn 0. Trang chuẩn bị không cấp token/lựa chọn; yêu cầu mở mới trả 409. Hai dòng sử dụng giữ nguyên, không sinh lượt thi.

**Nguồn AI bị gián đoạn (ROLL/AC-2).** [Lỗi trước sửa và hai ca sau sửa](ai-source-outage.json). Với nguồn AI thử báo timeout, chủ vẫn đọc được phiếu và gửi phiếu Khác; mã nguồn AI không hiện. Chọn lại mã cũ không sinh phiếu. Nguồn kết quả vẫn khả dụng; khi AI phục hồi, đúng liên kết cũ hiện lại. [Kiểm bytecode JAR nền](roll-stock-catalog.json): đổi thời gian chờ khóa không bỏ lệnh INSERT lúc khởi động.

**Bác hiệu chỉnh điểm và tab cũ (EXAM/QA).** [Hai ca độc lập trên cùng cây](score-review-decisions.json): bác phạm vi hai lượt; tab khác còn mở hộp duyệt nhận 409, tải lại thì thấy đã bác. Ba lượt giữ nguyên điểm và lịch sử, DB không có bản công bố. Nhánh duyệt chạy cùng bộ: khi mất phản hồi công bố, gửi lại vẫn chỉ có hai mã công bố. Ảnh hộp xác nhận 320 px và kiểm Esc thuộc ca bác. [Hành trình từ phiếu Hỗ trợ tới câu tự luận](desk-essay-navigation.json) được kiểm riêng.

**Hạn xử lý trên phiếu.** [Ca đỏ trước sửa, kết quả theo từng tệp và Chromium](desk-deadlines.json). Với trình duyệt đặt UTC, hai email riêng vẫn hiện đúng thời điểm hiệu lực và hạn phản hồi 17:30 giờ Việt Nam. Chuyển nhóm làm mất trạng thái trên màn đã mở và từ chối lượt đọc API cũ. 130 ca Vitest gồm các tệp nêu tên trong plan và hai ca ở màn đơn hàng. 14 ca hợp đồng kiểm các ngưỡng độc lập; chúng không xác nhận màn phiếu đã lấy hạn cấp bài từ miền thanh toán.

Backend: 2 ca API với PostgreSQL kiểm email chưa đủ/đủ thông tin, phản hồi của nhân viên, ngày D+7, lịch thiếu và sai nhóm. 3 ca của bộ tính lịch kiểm giờ kỹ thuật, hạn cấp bài qua hai năm và hạn phản hồi/ghi Có.

**Hạn cấp bài từ nguồn thanh toán.** [Lệnh, JUnit, biên nhận Chromium và hai hợp đồng API](purchase-grant-clock.json). Trên PostgreSQL, khoản thu chính lúc 16:30 ngày 31/12/2026 cho hạn 17:00 ngày 08/01/2027. Đúng hạn chưa cấp thì hiện cần đối soát; thông báo trùng và khoản thu dư không đặt lại hạn. Khi thiếu lịch 2028, giữ mốc đã thu và nêu năm thiếu. Trên Chromium đặt UTC, fixture qua giao năm 2020/2021 hiện đúng 17:00 và mốc đã cấp đủ; người có quyền phiếu nhưng thiếu ORDER.VIEW không nhận dữ liệu đơn. Các ca trước đây trên bộ quy tắc 72 giờ/gián đoạn không phải ca trình duyệt.
Trên một phiếu khác, nhân viên gửi phản hồi công khai trước hạn. API ghi nhận tin; giờ thanh toán và hạn cấp vẫn giữ nguyên, chưa sinh quyền mua hay lệnh hoàn.

**Phục hồi sang cụm trống (ROLL).** [JAR, dump, log và ba kết quả đọc](frozen-clock-restore.json). Cụm mới thiếu role bảo trì audit làm migration dừng với 42704. Khi khôi phục role NOLOGIN, chủ sở hữu và ACL, JAR ứng viên nâng đúng từ 84 lên 111 migration. Lượt ngắt giữa chừng không đổi dữ liệu; chạy lại hai lần giữ nguyên checkpoint. Bản sao đầy đủ giữ cả nguồn thu, quy tắc, hai phiên bản lịch và quyền mua thực; bản bỏ riêng dữ liệu hạn bị từ chối. API và worker của đúng JAR nền vẫn không khởi động lạnh trên bản sao chỉ đọc; chưa ký ROLL/AC-3.

**Đối soát lệnh đang bay qua mốc backup (ROLL/AC-3).** [Danh sách khi khóa ghi, hai bản restore và sổ PSP](pre-restore-refund-queue.json). PSP nhận 10.000 đồng trước backup và 6.000 đồng sau backup. Bản restore cũ không có dòng 6.000 đồng, bản ứng viên ghi PROCESSING. Cả hai lần đối soát vẫn tra hai mã gốc, giữ đóng và không gửi thêm. Phép kiểm khởi động lạnh của JAR gốc vẫn chưa đạt.

**Hồi quy LEDGER và METRIC.** [12 lớp được yêu cầu](regression/ledger-metric.json): 9 lớp chạy trong lượt hồi quy (44 ca); 3 lớp đã chạy trong C4 (11 ca). Cả hai lượt đều xuất mã từ cây `71199f6c3f38`.

**Các lớp hồi quy Maven còn lại.** [18 lớp và JUnit](regression/explicit-backend.json): 69 ca đạt. [Đối chiếu toàn bộ](regression/impact-audit.json): 35 lớp được nêu tên, 173 ca tính một lần, cùng backend, hợp đồng mobile và realm. Kết quả chưa ký QA cuối.

**Manifest cook cũ.** [Kết quả audit-lanes, checksum và phạm vi](regression/original-manifest-audit.json). Manifest ở trạng thái paused; lệnh trả 1. Năm task đã ghi done vẫn liệt kê worktree và mã phiên. Con số của lượt cook này không thay tiến độ local hiện tại; chưa ký QA/AC-3.

**06/12 · UNI-3037 / UNI-3038 · Đối soát theo mã hoàn.** [Hai bản restore và đối chứng](refund-reference-conflict.json). Nếu một mã PSP trỏ đến hai ID hoàn, giữ cả hai để đối soát, kể cả dòng đã kết thúc. Trên đối chứng chỉ tra một lần, không gán biên nhận cho ID nào. Kết quả chạy lại hai bộ dữ liệu đã lưu không đổi. JAR cũ vẫn chưa đạt ROLL/AC-3.

**07/12 · UNI-3037 · Quay lui từ bản tiền nhiệm đã vá.** [Hai bài Node đạt, không bỏ qua](roll-staged-predecessor.json). API đọc cấu hình đã khôi phục; PostgreSQL từ chối lần worker xử lý đúng đơn. Hai lần replay giữ nguyên dữ liệu. Đã đối chiếu hai lệnh với sổ PSP độc lập và dọn stack. Phạm vi kết quả là hai JAR ghi trong biên nhận; JAR lịch sử chưa vá vẫn trượt cả hai bài, chưa ký ROLL/AC-3 cho bản đó.

**W5 · Biên nhận riêng qua API.** [Ca iPhone và các mã máy chủ](ios-api-seeded-receipt.json) đạt 1/1 trên `69ad639b7b3d` ở AX XXXL: một phiếu, một tin bổ sung, hai tệp và không lộ cho B. Ba XCResult riêng: 37/37 hồi quy Swift, 2/2 kiểm holder/byte và 1/1 kiểm cuộn trên bố cục lớn. Bộ chọn tệp, lời đọc lỗi và Duo mở chưa ký.

**W5 · Chọn và gỡ PDF.** [iPhone vi/sáng và iPad en/tối](ios-picker-phone-tablet.json) đạt trên hai DB và hai chứng thư riêng. Cùng tệp được tải lên, gỡ rồi gửi phiếu thành công. Trên Duo vi/tối, Files dừng ở Recents trước khi mở thư mục; chưa đạt. Các ca quay về màn nguồn và lời đọc lỗi được kiểm riêng.

**HT-02 · Lời đọc và vùng lỗi trên iPhone.** [Tiếng Việt: ba lần Gửi rỗng, ba lời đọc](ios-form-speech-vi.json); [sáu ảnh XCTest gốc](ios-form-speech-vi-images.zip). Từng lời đọc hoàn tất trước khi Back về đơn, lịch sử hoặc kết quả. Ở chữ XXXL, bàn phím vẫn che phần dưới của lỗi ở cả ba màn. Lượt tiếng Anh dừng trước biểu mẫu vì không chạm được ô mật khẩu; chưa xác nhận tiếng Anh hoặc bố cục.

**HT-02 · Bàn phím ở AX XXXL.** [XCResult, hình học và phạm vi](ios-editor-keyboard-controls.json). Trên build cũ, iPad Air qua Back từ ba nguồn; [sáu ảnh iPad](ios-tablet-before-keyboard.jpg) cho thấy dòng cuối lỗi bị che. iPhone và Duo en đều dừng trước biểu mẫu ở ô mật khẩu. Trên mã mới `7dbaef298610`, control D080 đo đáy lỗi vi 483 pt, en 514 pt, mép bàn phím 583 pt; phím Đi gửi đúng một request tới fixture chủ động trả 401. Còn phải chạy app đã ký với API thật.

**Hồ sơ ↔ Nhật ký trên bản admin đã ghép.** [18 ca unit, 4 ca Chromium và 1 fixture Java](desk-current-roundtrip.json) đạt. Hai phiếu riêng trở về đúng dòng; sau khi rút quyền xem lượt thi, API chi tiết trả 403, nhật ký và đơn còn quyền vẫn trả 200. Không pull image. **HT-02 còn lỗi:** [đối chứng khi bật/tắt VoiceOver](ios-editor-keyboard-controls.json) 0/2; ảnh tiếng Anh cho thấy đáy lỗi 641 pt, bàn phím bắt đầu ở 583 pt.

**HT-02 · Đối chứng lời đọc sau sửa viewport.** [Hai XCResult và mốc Gửi → đọc xong → Back](ios-viewport-control.json); [hai ảnh XCTest gốc](ios-viewport-control-images.zip). Ở chữ XXXL, tiếng Việt và tiếng Anh đều ghi đúng một lời đọc lỗi. Sau khi khôi phục VoiceOver, đáy lỗi lần lượt 483 và 514 pt, trên mép bàn phím 583 pt. Đây là editor của cây `b577c8a54923` trên D080; chưa nghiệm thu ba nguồn bằng app đã ký và API thật.

**Duyệt điểm trên nguồn admin hiện tại.** [Hai quyết định, các phiên bản và biên nhận](grade-current-decisions.json); [hộp xác nhận 320 px](grade-current-reject-320.png). Chromium và fixture Java đều đạt 2/2 trên hai hồ sơ độc lập. Mất phản hồi rồi gửi lại vẫn chỉ có hai bản công bố đúng phạm vi. Khi bác, tab duyệt cũ nhận 409, điểm và lịch sử học viên không đổi, PostgreSQL không có bản công bố. Các nguồn phục vụ ca điểm trùng với cây iOS mới.

**Đối chiếu hồi quy.** Tám dòng [bảng ảnh hưởng của plan](impact-checks.md) đã nối tới ca duyệt điểm, hồ sơ ↔ Nhật ký hoặc Back trên iPad. Bộ kiểm đã đọc lại 56 dòng và đối chiếu checksum chứng cứ. Các kết quả giữ phạm vi và phiên bản của lượt chạy; chưa ký QA cuối.

**HT-02 · VoiceOver vẫn bật khi chụp.** [Mốc Gửi, đọc xong, chụp, Back](ios-active-editor-frames.json) và [ảnh gốc cùng frame](ios-active-editor-images.zip). Trên D080 ở cỡ XXXL, toàn bộ lỗi nằm trên bàn phím khi VoiceOver đang bật: vi còn 99,7 pt, en còn 68,7 pt. Cả hai frame so từ XCTest với trạng thái thiết bị trước và sau ảnh. **Duo Files trên backend thật** đã [chọn và gỡ đúng PDF](ios-duo-after-removal.json); không có POST. Sau khi nhập, XCTest không chạm được nút Gửi. Cả bốn cây giao diện màn Tài khoản được thu trước thao tác gỡ PDF (sớm hơn 59–86 giây), nên chưa xác định màn hình ở bước Gửi. Chưa đạt toàn ca. Hai phép đo dùng hai cây nguồn khác nhau.

**ROLL · Kiểm kê riêng API và worker.** [Bốn trường hợp bị từ chối và cặp đạt kiểm đọc](roll-inventory.json). Đúng hai JAR và bằng chứng đầy đủ mới qua được cả hai bài kiểm replay. API đúng mà worker còn ở bản lịch sử, cả hai ở bản lịch sử, ứng viên sai hoặc thiếu measurement đều bị từ chối. Đây là kiểm bằng hiện vật diễn tập; chưa kiểm kê môi trường thật và không mở lại ghi.

**Duo · Đưa nút Gửi vào vùng chạm được.** [XCResult và tọa độ cử chỉ](ios-duo-submit-control.json). Tám lượt vuốt W5 trước đó bắt đầu ở y=439. Trong đối chứng đúng editor, bàn phím bắt đầu y=418, nút Gửi vẫn ở y=892 sau tám lần vuốt, nháp còn nguyên. Khi vuốt phần biểu mẫu phía trên bàn phím, ca đã gửi và tới biên nhận đối chứng trên cả hai phiên bản editor. Chưa tính đối chứng cục bộ là gửi phiếu trên backend thật.

Ở lượt kiểm kê trước, develop có 537 ca đăng ký và ứng viên có 564. [Chỉ mục QA hiện tại](qa-packet.pre-pr.json) ghi từng kết quả, đúng cây nguồn và phần chưa đạt. Kiểm kê hiện tại là 539 và 566; không dùng các số này thay cho số ca thực chạy.

**Bàn giao iOS.** [Đối chiếu nguồn và log Xcode](ios-mac-source-handoff.json): patch gộp dựng lại đúng cây Mac. Trên `28ec1a1e`, toàn bộ cây app iOS và 25/28 tệp trong patch khớp; ba tệp của công cụ thu VoiceOver khớp byte và mode sau khi áp patch riêng vào index tạm. Lượt dựng host chẩn đoán `4b725eb8` hết dung lượng khi ghi log và XCResult; chưa có kết quả với backend từ lượt đó.

**HT-02: chuẩn bị phép đo trên ứng viên cuối.** Patch quan sát cũ không áp được lên XCTest 28ec1a1e. [Patch riêng và observer](ios-current-validation-tools.zip) đợi đúng một lời đọc mới từ nguồn đang mở, rồi giữ VoiceOver bật qua phép đo trước và sau ảnh, trước khi Back. [Kết quả chuẩn bị](ios-current-validation-tools.json): hai tệp Swift qua bước phân tích cú pháp bằng Xcode trên Mac, Python qua bước kiểm cú pháp. Chưa build/ký hoặc chạy trên thiết bị. Bản bàn giao ở Windows; Mac trả ENOSPC ngay khi tạo thư mục đích.

**HT-02 · Gói build đầy đủ và trạm kiểm.** [Gói chạy trên Mac](ios-final-build-inputs.zip) đã được [kiểm tra chỉ đọc](ios-final-build-preflight.json) bằng Xcode 27.1: 2.863 tệp khớp nội dung Git, mode và đích liên kết; đủ 12 bản phụ thuộc, app/UI, probe và chứng thư đúng nguồn. Trạm Windows từ chối build cũ, lượt chưa build và XCResult thật chỉ có lời đọc. Hai đối chứng thành phần vi/en đọc lại được khoảng hở; sáu tình huống sai khung, thời điểm hoặc run bị từ chối. Chưa build app và chưa có lượt live trên ứng viên.

**Chấm tự luận trên bản admin đã ghép.** [Sáu ca Chromium và 24 ảnh](grade-queue-regression.json): chấm ẩn danh, tranh khóa rồi nhận lại, chấm lại tới kết quả học viên, hai ca phân quyền và ma trận ảnh 390/1280 px ở vi/en, sáng/tối. Không bỏ qua hoặc retry. Ca đánh dấu lượt hỏng và ca duyệt/bác hiệu chỉnh điểm có fixture riêng.

**ROLL · Cửa sổ thử lại của worker.** [Bản sao gốc, hai mẫu độc lập và thời điểm khởi động](roll-window-diagnosis.json). Trên cùng DB, tiền nhiệm đã vá không đổi checkpoint; sau nâng cấp và restore, API đọc được cấu hình. Worker bật khi đơn đã 1.810 giây tuổi, quá cửa sổ 1.800 giây nên thiếu lần thử đúng đơn. Lượt này chưa đạt, đã dọn project và giữ đóng ghi.

**W5 · Chuẩn bị ba thiết bị trên cùng mã cuối.** [Đối chiếu trên Mac](ios-w5-final-inputs.json) và [gói build từ Windows](ios-w5-final-build-public.zip). Kiểm 2.864 tệp gồm probe, 12 bản phụ thuộc và chứng thư riêng iPhone/iPad/Duo. Gán chứng thư iPhone cho Duo bị từ chối. Lệnh build dừng trước khi ghi vì thiếu chỗ; chưa có app mới, chưa ký ca live hay màn trong Duo.

**Hồ sơ học tập trên bản admin đã ghép.** [Hai ca Chromium](learning-profile-regression.json) và [JUnit](learning-profile-junit.xml): người có quyền nhận 200 và thấy đủ năm khối trống; người thiếu quyền không thấy tab và trình duyệt không gửi yêu cầu đọc hồ sơ. Cả hai dùng cùng bản API/admin với lượt hồi quy hàng chờ chấm. Chưa ký QA cuối.

**W5 · Máy thực sự chạy XCTest.** [Ba XCResult trước đây, chữ ký app đang cài và 18 đối chứng](ios-w5-device-checks.json). Xcode ghi mẫu Duo là “iPhone”; UDID, loại máy trong CoreSimulator và runtime 27.1 xác nhận đúng Duo, không cho biết màn trong đã mở. iPhone 17 và iPad Air M4 ở 26.5. [Trạm cho bản cuối](ios-w5-final-station.zip) từ chối mở fixture nếu chưa có build mới. 12 ca cũ chỉ xác nhận bốn preflight trên mỗi thiết bị, không thay ca live hay hồi quy trên mã cuối.

**QA/AC-3 · Số ca trước PR.** [So develop với mã ứng viên](pre-pr-test-counts.json) và [tên phương thức theo tệp](ios-selector-counts.zip). Swift 6.4 đọc từ Git: XCTest đơn vị 741 → 757, UI 65 → 72; thêm 23 tên, không mất tên nào. Đây là số phương thức khai báo. Playwright vẫn đăng ký 537 → 564 theo biên nhận trước, do toàn bộ e2e, cấu hình workspace và lock không đổi. Số thực thi trên SHA của PR chờ CI cuối.

**ROLL · Hai nhịp worker sau restore.** [Đơn và thời điểm thật](roll-worker-window.json): trước lần khởi động lạnh, đơn đã 708 giây tuổi; ở lần nối lại là 881 giây. Hai log đều có đúng ID đơn và lỗi từ chối ghi; API đọc được. Bản sao giữ nguyên checkpoint trong khi sổ PSP độc lập vẫn có hai lệnh. Cả lượt còn trượt do lỗi biến cục bộ của collector, trước bước đọc bản sao ứng viên và đối soát cuối. Không ký ROLL từ lượt này.

**ROLL · Quay lui sau bước bảo trì tiền nâng cấp.** [Cùng DB qua ba JAR](roll-pre-upgrade-handover.json) và [2/2 phép kiểm Node](roll-pre-upgrade-handover.tap). Sau restore, worker thử đúng đơn trong cửa sổ 30 phút, PostgreSQL từ chối ghi; API đọc được. Dữ liệu nghiệp vụ khớp checkpoint trước nâng cấp; sổ PSP giữ cả hai lệnh, gồm lệnh gửi sau backup. Lộ trình này đòi hỏi API và worker đều đã ở đúng bản tiền nhiệm được kiểm trước khi nâng cấp. Không đủ điều kiện quay thẳng về JAR lịch sử hoặc mở ghi thật.

**ROLL · Mất phản hồi hoàn tiền.** [Ca Java với PostgreSQL và PSP thử](roll-lost-ack-current.json), [JUnit 1/1](roll-lost-ack-junit.xml). Ba lần gọi cùng khóa đều trả 201 và cùng mã hoàn; bộ nhận chỉ ghi một lệnh 80.000 đồng. Trạng thái vẫn chưa rõ. Dừng JVM trước commit không đổi checkpoint; chạy lại hai lần giữ đúng hai dòng nguồn, tổng 400.000 đồng. Không pull image; đã thu dọn container của lượt thử.

**Web → Android → iOS · biên nhận trên bản cuối.** [Trạm](ios-shared-final-station-public.zip) và [kiểm đầu vào](ios-shared-final-inputs.json). XCResult gốc của lượt trước khớp đúng ca đọc và chín ID web; preflight W5 của một iPhone khác bị từ chối. Helper đọc từ mã cuối; chỉ sau khi iPhone có bản ký mới và đã trả fixture W5 mới được chạy lại đủ ba client. Chưa dựng fixture hay chạy ca iOS mới.

**ROLL · Đối chứng gửi trùng sau mất phản hồi.** [Hai bộ nhận thử độc lập](roll-lost-ack-control.json): cả hai đã ghi lệnh và trả 201 cho relay trước khi phía gọi mất kết nối. Nếu fixture gửi lại, bộ nhận lưu hai lệnh 10.000 đồng cùng mã; cả hai lượt tra trả 409 và kiểm đối soát từ chối. Nếu giữ một lệnh, hai lượt tra mã gốc đều trả 200. [Sổ ảnh hưởng](impact-checks.md) kiểm lại JUnit và tóm tắt Maven của ca hoàn tiền, kèm JUnit C4 của công bố điểm và audit. Không chạy lại backend và không thay đổi kết luận cho JAR lịch sử.

**HT-02 · Đã build và ký ứng viên cuối.** [XCResult và dấu vân tay bản ký](ios-ht02-signed.json). Xcode 27.1 build ứng viên `28ec1a1e` với 12 gói đã ghim và 58 tệp UI, gồm observer dùng riêng cho VoiceOver. Bản plist trong ứng dụng đổi từ XML sang nhị phân; toàn bộ nội dung, chứng thư và hai địa chỉ fixture khớp. Đã kiểm chữ ký app/host/XCTest sau khi tháo ổ RAM chứa tệp trung gian. Đây là kết quả build; hai lượt vi/en, W5 và ca liên nền có nghiệm thu riêng.

**ROLL · Đối chiếu migration theo từng JAR.** [Kết quả](roll-flyway-checksums.json) và [chương trình kiểm](audit-roll-migrations.py): 84 phiên bản cũ còn nguyên sau nâng cấp, ứng viên thêm 27. Cả 110 checksum SQL khớp lịch sử PostgreSQL; migration Java không có checksum trong DB, đã so bytecode của nó và các lớp đi kèm qua ba JAR. Đối chứng thiếu migration hoặc sai checksum đều bị từ chối. Không thay kết luận khởi động của JAR lịch sử.

**iOS · W5 trên ba simulator cấp lại.** [12 XCTest và sáu XCResult gốc](ios-w5-renewed-preflight.json): iPhone, iPad và Duo mỗi máy đạt hai ca chứng thư/tệp và hai ca xử lý tin nhắn. Windows đã kiểm chữ ký, byte của app/host, thiết bị và selector từ XCResult. [HT-02 vi](ios-ht02-live-attempt.json): fixture tạo đơn và lượt thi đạt, nhưng XCTest dừng trước lời đọc đầu tiên; VoiceOver đã trả về trạng thái ban đầu. Chưa tính W5 live hoặc HT-02 đạt.

**HT-02 · Sửa bước mở hỗ trợ từ chi tiết đơn.** [Kết quả đối chứng](ios-ht02-order-control.json) và [năm khung hình gốc, patch cùng manifest](ios-ht02-order-proof.zip). Nút đã hiện ở khung 38,108 giây ngay trước lần vuốt đầu; lần vuốt thứ hai đã vượt nút. Helper cũ chỉ cuộn một chiều. Trên iPhone control, helper cũ trượt 0/1; helper mới đạt 2/2 khi đợi tải và khi phải cuộn ngược lên. Windows đã áp lại delta, đối chiếu cả 59 tệp Swift của UI host và 2.284 mục app ký. Đây chưa phải kết quả live Việt/Anh với backend.

**HT-02 · Tiếng Việt/sáng đạt trên ứng viên 28ec1a1e.** [XCTest và ba lần đọc](ios-ht02-final-vi.json), [ảnh và frame khi VoiceOver còn bật](ios-ht02-final-vi-frames.zip). Từ đơn, lịch sử và kết quả thi, bấm Gửi đọc đúng một lỗi cho mỗi nguồn, lỗi nằm trên bàn phím trước khi Back. Đã trả trạng thái VoiceOver và dọn fixture.

**iOS · Hồi quy giao diện trên tablet, duo.** [XCResult và selector](ios-shell-tablet-duo-regression.json). 6 ca đạt ở AX XXXL, không bỏ qua; đã đối chiếu SHA app đang cài với bản 28ec ký cho từng thiết bị. Kết quả trên Duo không xác nhận tư thế mở.

**iOS · Hồi quy giao diện trên phone.** [XCResult và selector](ios-shell-phone-regression.json). 17 ca đạt ở AX XXXL, không bỏ qua; đã đối chiếu SHA app đang cài với bản 28ec ký cho từng thiết bị. Kết quả trên Duo không xác nhận tư thế mở.

**HT-02 · Tiếng Anh/tối đạt trên ứng viên 28ec1a1e.** [XCTest và ba lần đọc](ios-ht02-final-en.json), [ảnh và frame khi VoiceOver còn bật](ios-ht02-final-en-frames.zip). Từ đơn, lịch sử và kết quả thi, bấm Gửi đọc đúng một lỗi cho mỗi nguồn, lỗi nằm trên bàn phím trước khi Back. Đã trả trạng thái VoiceOver và dọn fixture.

**Duo · màn trong còn thiếu.** [Trạng thái hai màn hình](ios-duo-inside-control.json) và [PNG gốc của màn ngoài](ios-duo-cover-control.zip). Simulator Duo 27.1 riêng giữ LCD-1 (2007×2853) inactive/off trước và sau lần chụp, còn LCD (1398×2034) active. Không có ảnh HT ở tư thế mở. Orca của máy Mac hiện không cung cấp native computer-use; cần GUI được cấp quyền hoặc thiết bị hỗ trợ để thu lượt còn thiếu.

**W5 · Biên nhận iPhone trên 28ec chưa đạt.** [Hai lượt độc lập](ios-w5-receipt-partial.json): lượt đầu XCTest đạt 1/1 nhưng không lưu được đối chiếu DB. Lượt sau DB ghi một phiếu, một tin và hai tệp; XCTest trượt khi đọc lại sample.pdf trước lúc mở app. Không ghép hai lượt. Sáu ca chọn tệp và quay về nguồn có fixture riêng.

**HT-03 · Lượt vi đầu trên 28ec chưa đạt.** [XCResult và thời điểm gọi API](ios-ht03-refresh-attempt.json): hộp thoại hệ thống VoiceOver Gestures che app khi test chờ Làm mới. Chưa bấm Làm mới, chưa ký lời đọc; VoiceOver đã khôi phục, fixture đã dọn. Hai lượt GET intake-state trả 200, log không chứa giá trị cho phép/từ chối.

**W5 · Host XCTest cho biên nhận.** [Kết quả 3/3 trên iPhone đối chứng](ios-w5-receipt-host.json): bytes PDF/PNG khớp Git trước lúc seed, vẫn so được sau khi dời thư mục, PNG bị sửa bị từ chối. App ký và thân ca A/B giữ nguyên. Biên nhận live kiểm bằng fixture riêng.

**W5 · iPhone en/tối, ca Back đạt.** [XCTest và fixture](ios-w5-phone-return.json): đã về đúng nguồn đơn, lịch sử, kết quả ở cỡ chữ AX XXXL. Không tạo phiếu, đã trả trạm. **HT-03:** [3 ca đối chứng trên máy riêng](ios-ht03-system-setup.json) kiểm nút OK của hộp thoại VoiceOver Gestures và một lời đọc giữa hai lần làm mới ở mỗi ngôn ngữ. Không thay hai lượt chạy với backend thật.

**W5 · phone · ảnh bàn phím và lỗi.** [Sáu ảnh gốc](ios-w5-phone-return-captures.zip) và [mốc trong XCResult](ios-w5-phone-return-captures.json) ở ba nguồn: đơn, lịch sử, kết quả thi. Cỡ chữ AX XXXL, en/dark.

**ROLL · Đối chiếu nền tích hợp hiện tại.** [Cây backend và JAR lịch sử](roll-current-base.json): backend của develop 2d848e42 trùng từng blob với ee6b8755. Đã đọc lại JAR lịch sử và hai log gốc của API/worker; cả hai khởi động lạnh bị từ chối ở thao tác ghi catalog. Do mã backend không đổi, kết luận giữ đóng vẫn áp dụng cho đúng JAR đã đo. Đây không phải kiểm kê môi trường thật.

**W5 · iPad gỡ PDF trước khi tải xong.** [Trace và đối chứng](ios-w5-picker-enabled.json): lượt cũ bấm nút đang vô hiệu, chỉ có PUT. Cùng một PDF, control cũ trượt, control sau sửa đợi nút bật rồi mới bấm một lần; có remove và post. Đã kiểm ba manifest theo đúng app và chứng thư của iPhone/iPad/Duo. Chưa tính control vào lượt W5 live.

**Duo · Files và Back ở màn ngoài, AX XXXL.** [Hai lượt backend trượt và bốn ca đối chứng](ios-w5-duo-rail.json). Picker cũ chạm ô PDF nhưng Files vẫn mở; không có yêu cầu tải lên. Trên máy riêng, chọn Danh sách từ thanh cạnh rồi chạm đúng PDF trả nguyên 327 byte. Back nằm ở thanh công cụ bên cạnh tiêu đề: ba ca đối chứng đạt, chưa xác nhận ba đường quay về trên backend. Hai host dùng chung binary XCTest trên cây 4179e84f. Lượt iPad web-run-050707 dừng trước XCTest: Keycloak hết giờ khi mở phiên ngay sau đăng ký (502); fixture đã dọn.

**iPhone · Ba ca còn lại dùng cùng host XCTest.** [Chữ ký app, host và đúng ba selector](ios-iphone-frozen-inputs.json). Biên nhận riêng, VoiceOver cho tin mới và reader liên nền dùng cùng UI binary 41a6. Reader chỉ được mở fixture sau bảy lượt W5 hợp lệ, với hai selector Duo trên host 4179e84f. Đã kiểm lại hai lượt Back thật và từ chối năm bộ bằng chứng bị tráo. Kiểm đầu vào không cộng thêm ca live.

**C5 · Bằng chứng web cho 13 màn.** [Mục lục theo màn, ca chạy và ảnh](c5-web-evidence-index.json). Đã kiểm SHA của 9 tệp kết quả trình duyệt, 43 PNG và đối chiếu 26 cặp màn–component trên cây nguồn hiện tại. VH-02 có ảnh gốc [320 px, tiếng Anh](vh-02-en-dark-320.png) và [1280 px, tiếng Việt](vh-02-vi-light-1280.png) của cùng ca chuyển nhóm. Ảnh desktop còn hiển thị trạng thái tải tại một khối. VH-01 có kết quả kiểm thẻ/bảng nhưng chưa có ảnh riêng. Phép hiệu chuẩn NVDA trên desktop tách riêng nhận đúng focus nhưng không ghi được lời đọc; chưa ký NVDA hoặc duyệt thiết kế cuối.

**Duo · gửi biểu mẫu rỗng, en/sáng, AX XXXL.** [Ba ca đối chứng và khung đo](ios-duo-empty-editor.json), [sáu ảnh gốc màn ngoài](ios-duo-empty-editor.zip). Cả ba bấm Gửi đúng một lần nhưng vẫn trượt: lỗi cao 373,33 pt, vùng giữa đáy thanh điều hướng và bàn phím là 336 pt. Đáy lỗi nằm trên bàn phím; mép trên vượt vùng kiểm. Ba lần Back ở lượt chẩn đoán về đúng nguồn, không đổi kết quả 0/3. Host Back 3e55f3c8 sửa cử chỉ gửi nháp rỗng, giữ app đã ký và điều kiện hiển thị. Đây là đối chứng cục bộ.

HT-03: [đối chiếu Windows với kết quả gốc trên Mac](ios-ht03-before-device.json). Hai lượt mới vi/en đã dọn fixture trước khi cấp thiết bị; không có XCTest hay kết quả VoiceOver để nghiệm thu.

Duo mở: [simulator đã đăng ký không còn trong ba danh sách](ios-duo-posture-inventory.json). Sáu kiểm tra offline của công cụ đạt, nhưng chưa dùng được nút Open trên đúng thiết bị; chưa có ảnh màn trong hoặc bằng chứng tuyến hỗ trợ.

Hồ sơ hỗ trợ: [19 ca kiểm thử đạt](desk-readable-history.json). Lịch sử ghi rõ hành động, kênh tiếp nhận và quy tắc thời hạn bằng ngôn ngữ đang dùng. Lý do chuyển nhóm giữ nguyên lời nhân viên. Hai ảnh VH-02 trong mục lục là ảnh trước sửa; chờ chụp lại từ bản admin mới.

Đã áp dụng [mẫu tiêu đề và bộ lọc từ develop](common-headers-filters.json) cho màn hỗ trợ, nhật ký và báo cáo. Đã kiểm quy tắc menu 800/801 px ở mã nguồn, 85 ca kiểm thử khác nhau đạt sau sửa và admin build thành công. Ảnh cũ không nghiệm thu bố cục mới; chờ kết quả Chromium của bản dựng này.

**HT-03 · vi/sáng trên host 41a6.** [XCResult và đối chiếu DB](ios-ht03-final-vi.json): tin mới đúng chủ được VoiceOver đọc xong một lần giữa hai lượt làm mới. Sau lượt thứ hai vẫn còn đúng một hàng cùng mã tin. Đã trả trạng thái VoiceOver, cỡ chữ và dọn fixture.

Các lượt chỉ chạy màn bị ảnh hưởng. [Phạm vi và lỗi trước khi mở trình duyệt](scoped-ui-fixtures.json): hàng chờ/nhật ký dùng một phiếu thật; báo cáo chỉ chạy luồng bộ lọc nháp/áp dụng. iPhone và iPad mỗi thiết bị có một ca riêng. Lượt Duo chưa tới bước tải PDF.

**Hàng chờ và nhật ký** đã qua [ca Chromium riêng](desk-filter-browser.json) trên bản dựng thật. Ảnh gốc, kích thước và kết quả trình duyệt nằm trong biên bản này.

Đã ghép dashboard, menu, hợp đồng API và quy tắc CI trên [develop hiện tại](develop-scoped-integration.json). 30 ca liên quan đạt và bộ chọn CI nhận cả tệp trong thư mục con. Kết quả cũ vẫn gắn với bản đã chạy, chưa dùng để duyệt bản tích hợp cuối.

Bộ chọn CI ghép mỗi bài lọc với đúng môi trường và bỏ chọn trùng. [Tám đối chứng và hai ca đang sửa dữ liệu hoặc đồng bộ](adjusted-scope.json) ghi rõ lượt nào chưa đạt; chưa duyệt phát hành.

Bộ lọc đơn hàng [đạt ca tích hợp trên sáu nhóm cần chú ý](order-attention-integration.json), gồm ranh giới 24 giờ và đơn trùng rời nhóm sau khi hoàn đủ.

**Bộ lọc báo cáo** đã qua [ca Chromium riêng](board-filter-browser.json) trên bản dựng thật. Ảnh gốc, kích thước và kết quả trình duyệt nằm trong biên bản này.

Đã ghép [ba thay đổi develop và kiểm đúng các màn bị ảnh hưởng](develop-dec7-affected.json). [Đọc sáu nhóm đơn trên bản sao phục hồi](restored-attention.json) cho cùng số lượng ở hai JAR; mốc chờ hoàn trả đúng giờ đã lưu. [PDF của Duo](ios-duo-staged-pdf.json) hiện khớp Git, chưa có lượt chọn lại. Chưa duyệt khởi động lạnh bản lịch sử hoặc mở ghi.

Đã ghép [phép kiểm chữ lỗi Duo](ios-duo-visible-text.json), chưa có lượt mới trên máy ký. [Dịch vụ đăng nhập Windows](ios-windows-login-readiness.json) khởi tạo đúng một lần, giữ nguyên tài nguyên. [Kiểm kê Playwright](qa-final-chromium-discovery.json) từ 540 lên 567 ca đăng ký; đây không phải số ca đã chạy.

**ROLL · Đạt AC-1–3 của diễn tập riêng.** [Biên bản và dữ liệu đối chứng](roll-local-acceptance.json): cùng JAR chạy trước nâng cấp và sau restore. Ở hai bản sao độc lập, mỗi đường worker và phục hồi thủ công cấp 1 quyền khi bỏ khóa, 0 khi khóa; khoản hoàn chưa rõ không được phát lại. Dữ liệu kiểm riêng của phần đọc đơn trên ứng viên hiện tại không thay thế phép kiểm đúng cặp JAR khi phát hành.

Trên Mac, [ba vùng chữ lỗi của Duo](ios-duo-native-pixels.json) khớp từng pixel với ảnh chuẩn. [Khi Files không hiện thư mục](ios-duo-folder-observation.json), XCTest sẽ lưu ảnh và số hàng khớp tại lúc lỗi. Chưa có kết quả chạy bản ký cho hai thay đổi này.

[Đối chiếu 56 dòng ảnh hưởng](impact-order-delta.json) giữ nguyên nguồn các kết quả cũ và kiểm riêng bốn tệp backend đã đổi. Ca sáu nhóm đơn và ma trận quyền đều đạt, các phép đọc đơn sau phục hồi và lọc hàng chờ có kết quả riêng. Đây là kiểm tra trước PR, chưa ký QA cuối.

Đã ghép biểu mẫu cấu trúc đề thi mới từ develop. [82 ca biểu mẫu](develop-exam-forms.json) đạt và giữ nguyên khóa dịch của hai nhánh. [Ca cập nhật mẫu trên PostgreSQL](develop-exam-migration.json) đạt trên backend đã ghép. Đối chiếu lại 56 dòng ảnh hưởng; các ca đơn hàng vẫn ghi đúng phiên bản đã chạy.

Nhật ký: [một ca Chromium và một ca Java](desk-journal-focused.json) đã xác nhận cả đường từ đơn hàng và lượt thi về đúng dòng với bộ lọc ban đầu. Thu hồi quyền lượt thi chặn cả trang đang mở và trang mở lại. [Ảnh 320/800/801/1280 px, JUnit và thay đổi của ca thử](desk-journal-focused.zip).

HT-01: [bộ lọc trạng thái thao tác được bằng bàn phím](learner-header-keyboard.json) trên 320 px tiếng Việt và 1280 px tiếng Anh. Từ 30 phiếu trang đầu, lọc tìm đúng phiếu đã giải quyết ở trang sau; quay lại đưa focus về phiếu, xóa lọc về Tất cả. [Ảnh trình duyệt và JUnit](learner-header-keyboard.zip).

[Bộ kiểm QA trước PR](qa-gate-status.json) đã kiểm chỉ mục mới với [log 56 dòng ảnh hưởng](qa-impact-pre-pr.log). Chưa ký QA cuối hoặc CI. Các đối chứng thiếu SHA/log, sai số đăng ký và tráo biên nhận đều bị từ chối.

Đã ghép quy tắc câu đơn/câu chùm từ develop: [269 ca giao diện và kiểu API](mapid-scoped-web.json), [7 ca backend](mapid-scoped-backend.json). [Bảng 13 màn web C5](c5-web-matrix.md) phân biệt kết quả trình duyệt, lời đọc và trạng thái còn thiếu. [Kiểm kê Chromium](mapid-chromium-inventory.json) giữ 539/566 ca đăng ký.

HT-01: [Orca thực sự đọc các nút trạng thái](learner-filter-speech.json) trên trang hỗ trợ học viên. Hai lượt tiếng Việt và tiếng Anh ghi nhận tên bốn nút sau Tab, trạng thái chọn sau Space và đúng phiếu sau khi lọc. [Mã công cụ và kết quả quan sát](learner-filter-speech.zip).

[Chỉ mục QA trước PR](qa-packet.pre-pr.json) đã đối chiếu trên bản ghép quy tắc câu đơn/câu chùm; đủ 56 dòng kiểm ảnh hưởng. Chưa có review hoặc lượt CI trên đầu PR.

Đã kiểm [trạng thái của năm màn vận hành](c5-web-matrix.md) và [đổi chiều truy vết bằng bàn phím](trace-direction-browser.json). Có [ảnh chiều xuôi](trace-forward-320.png) và [ảnh chiều ngược](trace-reverse-320.png) trên màn hẹp. [Chọn ca backend](backend-ci-profile-proof.json) đã kiểm cục bộ; [Duo](duo-source-proof.json) chưa chạy máy.

Đã ghép [các lượt kiểm đúng vùng ảnh hưởng vào gói trước PR](qa-packet.pre-pr.json); kiểm lại 56 dòng và giữ riêng các điều kiện native, review và CI chưa đạt.

Đã ghép thay đổi đề nhiều phần: [77 ca web và bản dựng quản trị](exam-parts-ui.json), [10 ca backend trên vùng giao](exam-parts-backend.json). [Kiểm kê Chromium](exam-parts-chromium.json) chỉ liệt kê năm tệp đổi; nhật ký chạy trước giữ đúng bản nguồn.

Đã cập nhật [gói QA trước PR](qa-packet.pre-pr.json) sau thay đổi đề nhiều phần. Biên nhận trên thiết bị iOS, nghiệm thu cuối và CI của PR vẫn mở.

Đã ghép thay đổi màn bài ôn, [kiểm 104 ca và dựng web quản trị](exam-review-ui.json), [đối chiếu thẻ hết lượt từ UI tới DB](eligible-grant-current.json) và bổ sung [các trạng thái web](c5-web-matrix.md).

[Đối chiếu và xuất CSV](report-details-export.json) đã đo lỗi, tải lại đúng mốc và tệp tải thật; [lời đọc trên màn truy vết](trace-reader-words.json) phân biệt kết quả tiếng Anh với phần chưa xác nhận ở tiếng Việt.

Đã đối chiếu [gói QA trên bản ghép màn bài ôn](qa-packet.pre-pr.json). iOS, luồng một biên nhận trên ba nền tảng, review và CI vẫn chưa đủ.

[Orca và Chromium tiếng Việt trên màn truy vết](trace-reader-vi.json) đã tự đọc đúng tên chiều, vai trò và trạng thái bằng cả ba phím. Giữ nguyên kết quả lượt trước theo đúng cấu hình và không suy ra kết quả VoiceOver.

Đã kiểm [trạng thái tải, thử lại và gỡ tệp](learner-upload-states.json) trên web học viên bằng một API và kho tệp riêng. Hai cỡ màn đều giữ đúng mã tệp và không tạo phiếu.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (verified-reader-upload). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

Đã tách [ca tạo biên nhận trên web](web-receipt-ci.json) khỏi backend dùng chung đang đóng tiếp nhận. Ca Chromium thật kiểm hai tài khoản, hai tệp; chưa phải lượt đọc chung trên Android/iOS.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (receipt-ci-packet). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

Từ hồ sơ hỗ trợ, [ba đích nghiệp vụ](case-destination-states.json) đều khôi phục bằng bàn phím sau lỗi ở hai kích thước. [Biên nhận nhật ký](journal-receipt-speech.json) ghi riêng phần Orca đọc được và phép kiểm thời điểm chưa đạt.

Trước khi sửa, hai ca Hỗ trợ đăng ký 0 bài trên CI dùng chung. [Các ca chuyển nhóm và cập nhật thành viên sự cố](desk-ci-scope.json) nay mỗi ca chạy đúng một bài Chromium với máy chủ riêng. Chưa có kết quả CI trên GitHub.

Trên màn Chi tiết nhật ký, [Orca đọc đủ thời điểm sau một phím](journal-time-speech.json); ba phép đối chiếu sai đều bị từ chối. [Bộ chạy biên nhận iPhone](iphone-receipt-runtime.json) đã dùng đúng API và web học viên trên Windows, chưa cấp thiết bị.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (scoped-journal-phone-packet). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

[Hai bộ chạy đã ký trên trạm Mac](ios-native-contracts.json) đã qua kiểm tra không dùng thiết bị. Hai tài khoản mới đăng nhập đúng trên bản web/API tích hợp của Windows; không tạo phiếu hay tin nhắn, môi trường đã dọn. iOS vẫn 3/7.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (native-contract-packet). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

[Biên nhận iPhone đạt trên bản sửa nút tệp. A đọc đúng hai tệp, B bị từ chối cho cả hai, sau đó hai lần mở tệp trên UI chỉ nạp đúng tệp đã chọn.](ios-current-phone-live.json) W5 4/7; chưa ký VoiceOver hay luồng đọc chung.

Đã đồng bộ develop #396. Lệnh chọn ca backend giống bản đã kiểm; chỉ có thêm hai dòng giải thích trong workflow. Không chạy lại suite.

[iPad : ca chọn PDF chưa đạt](ios-current-tablet-picker-failure.json). [Ảnh cuối trong Files](ios-tablet-picker-last-frame.png) đã ở trong thư mục khi test còn tìm hàng thư mục. Không có PUT, tệp tải lên hoặc phiếu mới. [Nguồn app và bộ UI đã ký](ios-current-device-lineage.json) ghi riêng cho từng máy; vẫn 4/7.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (ios-picker-phone-current-qa). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

[Duo: đã dựng và xác minh hai plan ký](ios-duo-build-current.json). [Lượt iPad sau sửa](ios-tablet-picker-retry.json) vẫn dừng ở phép tìm thư mục của Files; chưa có tệp tải lên hay phiếu. Không cộng điểm nghiệm thu cho build.

Đạt ca [quay về đúng đơn, lịch sử và kết quả trên Duo](ios-current-duo-origin-live.json). Đã đối chiếu XCTest gốc, app đã cài, dữ liệu và giải phóng lượt.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (duo-origin-current-qa). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

[Hai lượt Files](ios-picker-current-observations.json): iPad đã chọn List; Duo đã chạm vào ô PDF. Chưa có tải lên hay phiếu trong hai lượt. Đối chứng iPad xác nhận nút List vẫn tồn tại sau khi chuyển kiểu hiển thị. Lượt kế bị từ chối trước XCTest được ghi riêng.

[Điểm chạm PDF trên iPad](ios-file-selection-point.json): [frame đang hiển thị ngay khi lỗi](ios-ipad-failed-file-selection.png). iPad thật và Duo đối chứng báo cùng lỗi điểm kích hoạt của hàng; không có tệp nào được tải lên trong lượt iPad. Không tính đạt.

[Duo: Files không trả được URL của mục](ios-duo-files-provider.json). Cùng một lỗi FileProvider xuất hiện trong hai XCTest đỏ quanh thao tác PDF, không xuất hiện ở đối chứng đọc được tệp. Chưa chứng minh căn nguyên do cách ghi tệp; chưa cộng ca đạt.

[iPad đạt ca chọn PDF](ios-current-tablet-live.json) W5 6/7; chưa ký VoiceOver hay luồng đọc chung.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (ipad-picker-current-qa). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

Đã nhập cách chọn PDF trên iPad vào đúng helper UI. [Đối chiếu nguồn, W5 và đối chứng trên helper ghép](ios-ipad-picker-integrated.json). iPhone và Duo giữ hành vi trước khi ghép; kết quả W5 vẫn gắn với host thực đã chạy.

C5: [đối chiếu 13 màn](c5-web-matrix.md), [ảnh trạng thái rỗng và Làm mới bằng bàn phím](c5-empty-thread.zip). Hai ảnh mới chỉ dùng dữ liệu mẫu trên component web; các dòng kiểm trợ năng và CI còn thiếu giữ nguyên.

Đạt ca [chọn và gỡ PDF trên Duo](ios-current-duo-picker-live.json). Đã đối chiếu XCTest gốc, app đã cài, dữ liệu và giải phóng lượt.

Đã ghép [bộ chọn PDF trên Duo và ứng dụng cấp tệp dùng cho thử nghiệm](ios-duo-picker-integrated.json). Giữ cách chọn trên iPad và iPhone. Kết quả W5 gắn với đúng bộ đã ký và thực thi.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (duo-picker-current-qa). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

CI native chọn bộ test theo vùng thay đổi: [kết quả kiểm bộ chọn iOS và Android](ci-native-impact-selection.json). Build, lint và các kiểm cấu hình giữ nguyên; kết quả chạy trên GitHub được ghi riêng.

[VoiceOver cho tin mới](ios-current-incoming-voiceover.json): hai fixture độc lập, cùng chủ và tin với máy chủ. Mỗi ngôn ngữ đọc một lần, không đọc trùng sau lần Làm mới thứ hai; hai lần onboarding và hai lượt quan sát ứng dụng đều đạt.

Bàn hỗ trợ VH-01–04: [lời đọc Orca sau phím điều hướng và khi hỏi vị trí](desk-reader-components.json). Phép kiểm dùng component thật với dữ liệu mẫu; báo riêng khi không có tên tự đọc, không xác nhận NVDA hay quyền API.

Đã đối chiếu [lời đọc của bộ lọc, bảng và hộp thoại xuất báo cáo](report-orca-final.json) bằng Orca tiếng Việt trong Chromium, trên dữ liệu mẫu riêng.

Đã [tạo một biên nhận thật trên web và đọc đúng biên nhận đó trên cả hai nền tảng native](current-three-client-receipt.json). Phép kiểm [NVDA trên Windows](ci-nvda-control.json) chạy riêng trên PR; kiểm DOM cục bộ không thay cho lời đọc.

Cập nhật [gói QA](qa-packet.pre-pr.json) theo các lượt kiểm vùng ảnh hưởng (final-live-qa). Không thay đổi điều kiện nghiệm thu trên thiết bị và PR.

Hai bộ công cụ trạm Mac ở trên là bản chia sẻ công khai; tham số kết nối thay địa chỉ của trạm thật. [Đối chiếu bản gốc và bản chia sẻ](public-station-archives.json).

[Kiểm trên PR #35](https://github.com/zone17th/thi-360/pull/35): [NVDA đọc tên bộ lọc HT-01](ht01-hosted-nvda-filter.json) trên Windows; [kiểm ba bản sửa CI theo vùng](pr35-scoped-fixes.json); [sửa focus của liên kết quay lại](desk-skip-back-speech.json) sau khi bỏ qua thanh điều hướng quản trị. Các kết quả được ghi theo bản đã chạy.

[Sau review trên PR](pr35-reviewed-fixes.json): đã sửa tranh chấp khi mở hai tệp trên iOS, giữ đúng nguồn khi quay lại từ chi tiết Nhật ký và giảm số hàng đưa vào Java khi phân trang. Các kết quả iPhone ở trên giữ nguyên bản đã chạy. Trên bản sửa trình xem tệp, chỉ hai luồng biên nhận cần chạy lại với app đã ký.
