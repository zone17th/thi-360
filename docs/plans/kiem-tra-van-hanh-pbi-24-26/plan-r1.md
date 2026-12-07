# UNI-3010 · Review độc lập kế hoạch R1 (full)

**Kết luận: cần sửa kế hoạch.** Có **4 blocking, 6 should-fix, 0 minor, 0 needs-human**. Bốn điểm chặn là: căn cứ nhận diện kênh native ở máy chủ; phân biệt lệnh hoàn thất bại với lần hoàn đã thành công rồi bị bác; nguồn và nơi thi hành hạn bắt đầu lượt; tính tương thích iOS ngay ở lần nhập hợp đồng learner. Không thiếu mã AC hoặc màn trong ma trận. Kết quả này không mở G2, G3, quyền sản phẩm hay phát hành.

Reviewer đọc độc lập bản đóng băng (kind `plan`, round 1), spec 1.1.1, design, project profile, nguồn nghiệp vụ và checkout được giao; áp dụng trực tiếp cả bốn lens **adversarial, edge-case-hunter, traceability, test-impact** của `zone17-builder/references/doc-review.md`. Không dùng bản nháp/thảo luận của tác giả. Số dòng **P/S/D** bên dưới là dòng trong snapshot **plan.md/spec.md/design.md**; đường dẫn mã tính từ checkout `.tmp-uniai/UNI-3010`. “Kiểm lại” là tiêu chí cho bản sửa hoặc bằng chứng tương lai khi được phép triển khai, không phải yêu cầu chạy sản phẩm ở vòng tài liệu.

## Phát hiện

### P1-1 · blocking · Máy chủ chưa có căn cứ phân biệt Android với iOS cho cổng nhận tin/tệp

**Lens:** adversarial, traceability. **Vị trí:** P20, 46, 346–356, 556–557, 567, 579; S60–66. P346 yêu cầu “WEB/ANDROID/IOS”, nhưng `shared/security/LoginChannel.java:3–5` chỉ có `WEB, MOBILE`; `identity/application/AuthService.java:358` lưu phiên native với `LoginChannel.MOBILE`; `shared/security/SessionFilter.java:104` chuyển kênh của phiên vào authentication. Đó là trạng thái của checkout, không phải kết luận về mọi môi trường.

**Kích hoạt → hậu quả:** Android đã được duyệt còn iOS chưa, hoặc phiên native cũ không có nền tảng. Tra cờ theo mỗi tên trong fixture chưa chứng minh được máy chủ chọn đúng cờ cho yêu cầu thực. Nếu lấy nhãn do máy khách tự khai làm căn cứ duy nhất, kênh chưa công bố có thể nhận dữ liệu; nếu dùng một cờ MOBILE chung, hai kênh không còn mở độc lập.

**Sửa và kiểm lại:** giao CONTRACT/POLICY cùng chủ phiên định nghĩa nguồn nhận diện, cách ràng với phiên/yêu cầu, hành vi khi không xác minh được và đầu vào cho cả SUP lẫn FILE. Trong lúc chưa có cách phân biệt đủ tin cậy, ghi rõ trường hợp nào giữ đóng; không tự chọn cho phép cả hai. Bổ sung ma trận Android mở/iOS đóng, đảo chiều, phiên cũ/nhãn không khớp, cho cả gửi nội dung không tệp và tải byte; xác nhận kênh đóng không ghi dữ liệu. Việc thử bằng chính sách giả độc lập với G-LEGAL.

### P1-2 · blocking · Một quyết định đã bị đảo 09 vẫn có thể khớp điều kiện hoàn tay “FAILED”

**Lens:** edge-case-hunter, adversarial. **Vị trí:** P465, 470, 472, 482–496, 605, 627; S89, 100–101. Plan đã khóa đúng *cùng* căn cứ xuyên người/phiếu và không tự chi khi có 09. Nhưng P470 cho hoàn tay sau “API **của cùng quyết định** đã FAILED thực sự”; không phân biệt thất bại trước thành công với lệnh từng thành công rồi bị bác. `commerce/refund/domain/Refund.java:249,255–269` đưa cả hai vào `FAILED`; `RefundService.java:654–666` thêm cờ cần tra soát, còn nhánh ghi hoàn tay ở `RefundService.java:375–395` dựa trên số khả dụng và lệnh API thất bại. S101 yêu cầu đối với 09 muộn “tra mã cũ … không gửi lại tiền”.

**Kích hoạt → hậu quả:** ở M1 đã ghi hoàn 50.000; tại M2 có 09, cùng quyết định, vẫn đang đối soát. Chỉ thu hẹp phép tra FAILED về decision ID chưa loại được chính dòng này. Hai phép thử “09 không *tự* chi” và “FAILED của *quyết định khác* không đủ” vẫn có thể đạt dù thao tác thủ công trên quyết định bị đảo được ghi thêm.

**Sửa và kiểm lại:** đưa trạng thái đối soát sau 09 vào quyết định và điều kiện máy chủ ở mọi lối ghi chi; tách trường hợp API thực sự thất bại và được phép ghi nhận hoàn tay với chứng từ, khỏi khoản đã đảo đang tra soát. Ca âm: sau M2, người thứ hai có ORDER.REFUND và bằng chứng nhập trên form vẫn không tạo khoản chi/ghi hoàn tay mới khi hồ sơ chưa giải quyết; giữ đúng một dòng đảo và cờ. Ca dương độc lập cho thất bại đủ căn cứ, cùng quyết định, có chứng từ và xác nhận lần hai. Không suy tiền đã về từ 00/06, hoặc suy quyền chi từ 09.

### P1-3 · blocking · Gia hạn nguồn có hạn chưa nối tới cổng thực sự cho bắt đầu lượt

**Lens:** traceability, test-impact. **Vị trí:** P439, 451, 603, 607, 614, 620, 626; S43, 56, 81, 90. FLOW dự kiến “lưu hạn cũ/mới” trong `commerce/entitlement/extension/`; AC kiểm grant có hạn/hết hạn/vô hạn. SUP đã hứa kiểm **không mở được lượt** cho lớp hết hạn ở W2. Trong checkout, `attempt/application/AttemptStartService.java:427` gọi `EntitlementPort.reserve`; `commerce/entitlement/application/EntitlementPortImpl.java:71–93` chọn grant còn lượt, và `EntitlementGrantRepository.java:48–54` lọc theo số lượt, không theo hạn. Các cột của lần giao lớp trong đặc tả `docs/specs/2026-11-22-giao-bai-thi-theo-lop.md:39–58` không cho sẵn hạn bắt đầu để gán cho mọi grant.

**Kích hoạt → hậu quả:** một nguồn có hạn đi qua mốc hết hạn, sau đó có gián đoạn đủ 48h. Bảng điều chỉnh có thể ghi thêm 48h và test sổ điều chỉnh xanh, nhưng lệnh mở lượt thật vẫn ra cùng kết quả trước và sau. Hoặc lane tự đặt hạn cho nguồn lớp vốn không có hạn để tạo fixture.

**Sửa và kiểm lại:** chỉ ra producer có bằng chứng của hạn gốc, quy tắc chọn grant còn hiệu lực và consumer tại lệnh bắt đầu; giao chủ file/đường bàn giao trước khi ký AC liên quan. Nếu nguồn thật chưa có, nói rõ nhánh chưa khả dụng và phần chỉ được chứng minh bằng hợp đồng, không tự đặt hạn sản phẩm. Ca chấp nhận phải quan sát mở lượt thật quanh hạn cũ/mới, nguồn vô hạn/bù, replay sự cố và lượt đã bắt đầu; một hàng thời gian thay đổi trong DB không đủ.

### P1-4 · blocking · Snapshot mobile đổi ở W2/W3 nhưng bộ kiểm Swift cố định chỉ được nhắc đến ở W5

**Lens:** traceability, test-impact. **Vị trí:** P21, 58, 68–69, 159, 765–786, 925, 942–945. B2 đòi chứng minh CI tương thích “trong chính lần nhập đó”; W4 không đợi Mac và giao cho IOS kiểm Swift sau. `.github/workflows/ios.yml:6–9,180–189` chạy cả unit target khi đổi `contracts/mobile/**`. `apps/ios/Thi360Tests/Session/ContractFixturesTests.swift:9,94–109` so **mọi** operation với một tập ID viết tường minh; dòng 163–180 và 503–506 làm thất bại fixture thành công chưa có nhánh giải mã. Không task nào trong B2/CLIENT/IOS nhận sửa bộ kiểm này tại lần thêm operation/fixture đầu tiên.

**Kích hoạt → hậu quả:** SUP hay FILE thêm route learner đúng allowlist, schema mới sinh đúng và Kotlin đạt. Swift vẫn có thể đỏ một cách xác định do thiếu mục ở tập ID hoặc thiếu ánh xạ fixture mới. Chờ IOS W5 không thể đồng thời bảo đảm điều kiện nhập của chính producer. Đây không phải lý do bắt các task chỉ thay API admin, thiết kế UI hay báo cáo chờ simulator.

**Sửa và kiểm lại:** lập lượt ghi cho input/allowlist, fixture, index và bộ kiểm native chịu ảnh hưởng ngay ở lần thay đổi ABI learner; ghi người cập nhật Swift ID/decoder. Tách khả năng kiểm ABI trên macOS/CI khỏi runner ma trận UI tại G-MAC. Nếu chọn cho nhập có điều kiện khi chưa có Mac, ghi rõ phần chưa được chứng nhận và cạnh bàn giao tương ứng thay cho tuyên bố CI đã tương thích. Ghi trình tự tái tạo: exporter thật ghi `backend/target` (`OpenApiExportIT.java:180–183`, `MobileOpenApiExportIT.java:166–169`), cập nhật hai snapshot từ output mới, sinh TS từ **snapshot vừa thay** (`packages/api-client/package.json:10`), so Diff và chạy fixture/giải mã. Kiểm bằng một method learner mới và một fixture thành công của nó; full web và native dùng cùng SHA.

### P1-5 · should-fix · Thiếu đầu cấp thẩm quyền nguồn cho ba phép có người được giao riêng

**Lens:** adversarial, traceability. **Vị trí:** P266–292, 509–515, 552, 559, 605; S62, 80, 116. ACCESS bàn giao bốn quyền và hai loại scope (nhóm phiếu/nhóm chỉ số). EXAM lại tiêu thụ “ủy quyền theo ACCESS” để duyệt chuyên môn; FLOW cần kế toán *được giao* ngoài ORDER.REFUND; FILE cần người có thẩm quyền ra lệnh giữ/bỏ giữ và người được đọc riêng từng hồ sơ. Plan có yêu cầu “ai được làm”, thiếu đầu ghi/đọc ủy nhiệm, đối tượng mà ủy nhiệm áp dụng và chủ kiểm đối với ba trường hợp. Riêng realm master trả toàn bộ bit, version 0 (`identity/application/AuthzSnapshotService.java:243–244`, `shared/security/RequirePermissionAspect.java:102–107`); đây là hành vi nền tảng có chủ ý, không chứng minh có ủy nhiệm chuyên môn.

**Kích hoạt → hậu quả:** có GRADING.MODIFY, ORDER.REFUND, SUPPORT.MODIFY hoặc toàn bộ bit, nhưng không có đúng ủy nhiệm; một lane có thể hiểu đủ quyền bit, lane khác dùng cờ chỉ có trong fixture. Những người có hai quyền báo cáo cũng không mặc nhiên được xem chứng từ hay vật bảo toàn.

**Sửa và kiểm lại:** lập bảng nhỏ cho từng hành động: permission hiện có + bản ghi phân công/ủy nhiệm + đối tượng + thời điểm thu hồi, miền cung cấp, lane thi hành, đường đọc trực tiếp và dữ liệu thử. Không nhất thiết thêm bit mới, không cấp quyền thật. Thử đủ bit nhưng sai phân công, được giao đúng rồi bị rút, người lập tự duyệt, CSKH gọi giữ/bỏ giữ/đọc vật đang giữ, và ca dương có đúng ủy nhiệm; bảo toàn hành vi master đã chốt của PBI-01/02 đồng thời giữ riêng điều kiện nghiệp vụ.

### P1-6 · should-fix · Một caller hoàn tiền cũ nằm ngay trong bộ nghiệm thu của nhánh EXAM song song

**Lens:** traceability, test-impact. **Vị trí:** P89–90, 117, 469–470, 475, 495–496, 540. MONEY thay ý nghĩa của lệnh hoàn trực tiếp: phải tra/đối chiếu căn cứ, không cho actor + khóa mới + lời khai trở thành quyết định. `e2e/tests/grading-attempts.spec.ts:803–817` lại trực tiếp gửi số tiền, lý do, `verifiedSystemError` và khóa mới, rồi **đòi 201/SUCCEEDED** để chuẩn bị ca chặn bù. `commerce/refund/RefundApiIT.java:209–223` cũng trông đợi lệnh thứ hai tạo hoàn chỉ với payload cũ. Gọi tên bộ hồi quy không giải quyết khâu tạo căn cứ; file e2e cũ không nằm trong đường sở hữu của lần đổi hợp đồng.

**Kích hoạt → hậu quả:** EXAM đạt trên API cũ nhưng hỏng ở phần chuẩn bị dữ liệu sau khi MONEY nhập; hoặc giữ đường hoàn qua lời khai để làm xanh bộ thử. Lỗi khâu chuẩn bị che mất hành vi bù cần kiểm.

**Sửa và kiểm lại:** MONEY sở hữu helper/fixture tạo căn cứ xác minh tại nguồn và cập nhật các caller cũ trong cùng lượt thay đổi; giữ assertion bảo vệ cấp bù và giới hạn tiền. Ghi test giao nhau cần chạy trên đầu tích hợp có cả hai nhánh, không cần khóa toàn bộ W2. Một ca dùng payload cũ khi chưa có căn cứ phải không chi; ca chuẩn bị đúng căn cứ mới tới được assertion về bù.

### P1-7 · should-fix · Bằng chứng đi xuyên hai màn/nền tảng không khớp lịch “độc lập” của W5

**Lens:** traceability, test-impact. **Vị trí:** P98–106, 120–122, 903, 944–946, 965–967, 1005, 1020, 1174. Hai lane native phải đọc “biên nhận do web tạo” khi WEB còn chạy song song và không có cạnh mềm. JOURNAL nhận kiểm điểm vào từ chi tiết lượt nhưng **DESK** sở hữu file lắp điểm vào; DESK cũng dùng đích JOURNAL. Khác file không làm xuất hiện tuyến đầu kia. Ngoài ra `.github/workflows/ios.yml:255–266` bỏ qua các smoke hiện hữu cần backend thật; macOS có simulator chưa đủ cho ca biên nhận. Checkout đã có cách truyền địa chỉ backend thử vào app tại `apps/ios/Thi360UITests/Smoke/SmokeAgainstBackendUITests.swift:9–18,47–54`.

**Kích hoạt → hậu quả:** native hoặc JOURNAL xong code trước WEB/DESK; không có đối tác/seed chung để ký phép thử mà plan ghi cho task. Máy Mac khác host có thể chạy unit/UI giả nhưng không liên lạc được backend của lane kia.

**Sửa và kiểm lại:** giữ quyền bắt đầu độc lập. Nêu rõ ca nào chỉ cần fixture được tạo bằng API thật của CLIENT trên backend riêng và ca nào yêu cầu thao tác bằng **UI web thật**; đặt các ca xuyên web–app và DESK–JOURNAL vào một lần ghép có chủ (hoặc cạnh mềm một chiều), tránh hai task đợi nhau. G-MAC/QA ghi endpoint backend thử mà simulator truy cập được, phiên/seed/ID chung giữa hai client trong cùng ca, tách khỏi lane khác. Kết quả cần ID và nguồn quay về thực; không suy từ CI iOS chung.

### P1-8 · should-fix · Thu hẹp quyền của *đối tượng* giữa hai bước xuất chưa có chủ cung cấp lịch sử

**Lens:** edge-case-hunter, test-impact. **Vị trí:** P270–282, 598, 805, 1038–1044, 1053, 1064, 1187; S41, 151–154. EXPORT đã thiết kế đủ bốn cổng và cấm dùng lại job khi đã mất rồi được cấp lại quyền. ACCESS mô tả thay phiên bản khi cấp/thu hồi scope của principal; FLOW lại chuyển **phiếu** sang nhóm mới trong giao dịch riêng. Cả hai đều là đầu vào của quyền theo từng đối tượng khi xuất chi tiết hỗ trợ. Không thấy giao kèo đưa lịch sử thay đổi của đối tượng/quan hệ đó vào quyết định vô hiệu job.

**Kích hoạt → hậu quả:** snapshot chi tiết có một phiếu ở nhóm A; phiếu chuyển A→B→A trong khi job đang chạy, người tạo vẫn chỉ thuộc A, role và quyền REPORT không thay đổi. So các bit/phạm vi principal và trạng thái hàng hiện tại ở cả bốn lần đều có thể ra cùng giá trị; tệp cũ lại tải được dù đã có một quãng mất quyền. Đây là thiếu producer/ca thử, không phải thiếu cổng kiểm READY.

**Sửa và kiểm lại:** giao FLOW/miền nguồn phát biến động quyền theo hàng, ACCESS/REPORT/EXPORT xác định phiên bản hoặc dấu hủy bền vững mà job phải đối chiếu; có thể vô hiệu bảo thủ nếu không chứng minh được tính liên tục. Bổ sung ca chuyển A→B→A giữa hai điểm dừng, job chi tiết cũ bị khóa vĩnh viễn kể cả metadata, job mới theo quyền hiện tại hoạt động; tệp tổng chỉ cần phạm vi tổng của chính nó.

### P1-9 · should-fix · Diễn tập quay về binary cũ chưa khóa được writer cũ

**Lens:** adversarial, test-impact. **Vị trí:** P35, 470–473, 1117–1140; S98–103, 187. ROLL đòi “chạy bản app tương thích cũ rồi restore” và thử ngắt sau side effect. Tắt màn/worker mới không chứng minh API/worker của binary cũ ngừng ghi. `commerce/admin/application/OrderRecoverService.java:103–111`, `commerce/fulfillment/application/FulfillmentService.java:128–132` và `RefundFulfillmentGateIT.java:209–216` xác nhận baseline vẫn cho cấp sau hoàn chính một phần; `commerce/refund/application/RefundService.java:375–390` dùng mô hình khóa cũ.

**Kích hoạt → hậu quả:** bản cũ được khởi động với worker hoặc đường ghi còn hoạt động trên DB đã có quyết định mới. Nó có thể xử lý đơn khác quy tắc trước khi đối soát; khôi phục DB không đảo được tác động đã đi tới cổng thanh toán.

**Sửa và kiểm lại:** nêu trình tự khóa đường ghi ở lớp độc lập với binary cũ, dừng/thoát worker, ghi checkpoint, chỉ đọc/đối chiếu khi chạy bản trước; điều kiện được nhận ghi trở lại sau restore với nguồn ngoài. Trong diễn tập cô lập, để sẵn đơn hoàn phần còn thiếu grant và một lần chi chưa rõ; chứng minh bản cũ không phát grant/call cổng. Đây là yêu cầu của kịch bản rehearsal, không phải yêu cầu làm rollback thật.

### P1-10 · should-fix · Bảng rủi ro gọi đúng hành vi “chờ chứng từ” là lý do chặn cả nghiệm thu

**Lens:** traceability. **Vị trí:** P20–22, 159, 605, 615–628, 1185; S80, 89, 138–144. P1185 gộp “có hai lệnh hoàn” và “00/06 chưa chứng minh ghi Có” rồi ghi chung “chặn … nghiệm thu AC-6/8/11”. Trong S89, tiếp tục đếm hạn/chuyển đối soát khi chưa có chứng từ **chính là kỳ vọng đạt AC-6**; AC-11 theo mốc sổ tiền không đợi xác minh tiền về.

**Kích hoạt → hậu quả:** PSP chưa cấp chứng từ thật nhưng fixture đã chứng minh đủ nhánh tài chính. Có thể đánh trượt sai AC-6/11 hoặc đòi chứng từ ngoài đời để ký kế hoạch; ngược lại, hai lệnh chi thật trong cùng quyết định lại là lỗi hành vi phải chặn.

**Sửa và kiểm lại:** tách ba hàng: (a) tác động trùng/sai số → chặn AC bị hỏng; (b) chưa có xác nhận → cấm đánh dấu tiền về, vẫn kiểm bằng fixture được dán nhãn; (c) thiếu phê duyệt/chứng cứ môi trường → giữ capability thật đóng. Đọc lại bảng E với cùng ca “00/06, chưa có chứng từ, tới hạn”: kết quả kiểm đúng là chờ và không chi lại, việc phát hành vẫn độc lập.

## Phạm vi đã kiểm và các điểm không quy lỗi

| Đặc tả và quyết định | Task/màn đã đối chiếu | Kết quả kiểm đường đi |
|---|---|---|
| R-1, AC-1/2; D-2/6 | SUP → CLIENT → WEB/ANDROID/IOS; HT-01/02/03 | Có ba trạng thái gửi, retry theo chủ/tin/tệp, thiết bị khác tìm biên nhận, lỗi trường và 404 không phân biệt. SUP phân biệt tham chiếu thử với hai byte thật bên FILE; ca hạn nguồn và ca liên nền tảng cần P1-3/7. |
| R-2, AC-3/4; D-4/5 | POLICY, FILE, ACCESS, FLOW → HT/VH-02 | Có đúng 3 × 10 MiB, byte thực/quét, cách ly tin cũng như file; mồ côi +24h, phiếu mở từ giờ nhận +90 ngày, đóng trước hạn từ giờ đóng +90 ngày, đóng muộn không hồi sinh, xóa chủ ngay trên đường đọc trước khi dọn byte, bỏ giữ sau hạn không tính lại 90 ngày. `AccountSelfDeletionService.java:208–210` gọi `softDeleteAndPublish`; `UserAdminService.java:1276–1277` phát `UserDeleted`. Không kết luận thiếu producer xóa tài khoản. Vấn đề thực là P1-1/5. |
| R-3, AC-5/6; D-1/2 | SUP/FLOW/FILE, DESK → VH-01/02/03, HT-03 | Có giữ nguyên hai lịch sử, chuyển nhóm đồng thời, chống ghi đè, mất hàng/tổng/tệp; 24 giờ làm việc, 48 giờ cấp trừ lễ, đúng 72h khác quá 72h, D+7 email, 3/7 ngày làm việc, mốc giờ về tiền không lấy từ 00/06. Có hoàn dư, tiền sau xóa, phần chưa dùng và ngoại lệ. P1-3/5/10 giới hạn phần chứng minh. |
| R-4, AC-7/8; D-6/7 | MONEY, FLOW, DESK → VH-04 ↔ màn đơn; LEDGER/TRACE | Dùng đúng quyền ORDER.VIEW/RECOVER/REFUND tại controller. Chặn cấp mới khi hoàn **khoản chính** 20.000/120.000, giữ quyền đã có; không dùng hoàn dư để chặn nguồn chính. Hai người/hai phiếu cùng căn cứ 30.000 chỉ một lần chi; 90.000 bổ sung đòi căn cứ mới và kiểm hạn mức nguyên tử. P494 gọi đúng tên test cũ đang mong **cho** cấp sau hoàn phần. Không quy lỗi thiếu các quy tắc đó; P1-2/6/9 xử lý nhánh và consumer còn lại. |
| R-5, AC-9/10; D-3/6/7 | EXAM, ACCESS, DESK → VH-02/04, HT-03 | Đã tách trả chỗ STARTING, tiếp tục lượt hợp lệ, đóng + SYSTEM_FAULT mới bù. Ba lối chấm rõ: retry GRADING_ERROR giữ snapshot và bác SCORED; mở lại tự luận giữ điểm cũ tới finalize; hiệu chỉnh điểm tự động đã công bố cần phạm vi v1/v1 khác v2, người duyệt độc lập, phiên bản cũ/mới và chống công bố lặp. Khớp `AdminAttemptController.java:70–94`, `AdminGradingController.java:99–126`; AI vắng vẫn gửi “Khác”. P1-5 là chỗ **cấp căn cứ ủy quyền**, không đề nghị gộp ba lối hay mở hành động thật. |
| R-6, AC-11/12; D-7/8 | MONEY/EVENT → LEDGER/METRIC → REPORT/BOARD; BC-01/02 | Tám nhóm có đơn vị và mốc: mua theo tập người/đơn ở paid_at, cấp theo giờ cấp, thu chính/dư/ngày phân loại, hoàn/đảo theo ngày miền chốt, FULL/0 thật/đang chấm, MAPID, AI thiếu khác 0, tin khác phiếu. M1 = 70.000, M2 = 120.000, ngày đảo riêng = +50.000; không sửa M1, không ghi đảo như tiền thu mới. |
| R-7, AC-13/14; D-8 | REPORT → EXPORT → BOARD; BC-01/02/03 | Mốc nguồn đã commit; nháp khác áp dụng. Tạo → chạy dưới quyền chủ → trước READY → mỗi lần tải; TTL từ READY, quyền xem + xuất + scope, thêm quyền nguồn khi chi tiết; metadata và byte cùng bảo vệ, không có PII/công thức. P1-8 chỉ ra một thay đổi quyền theo hàng giữa các cổng. |
| R-8, AC-15/16; D-5 | EVENT, TRACE, JOURNAL; NK-01/02 | Có nguồn cho đổi quyền/giá/câu/điểm/tiền; allowlist trước outbox, ghi cùng transaction, replay, kho nóng 8 quý/lưu vĩnh viễn, không tự xóa liên hệ hợp lệ trong bản cũ. Tra TT-2401 trực tiếp chỉ một dòng, TT-2501 độc lập; không đếm toàn đồ thị. |
| R-9, AC-17/18; D-5/6 | TRACE → CLIENT → JOURNAL/DESK; NK-03 và VH-02/04 | Có hai chiều qua khóa có bằng chứng, mua/FREE/lớp/bù, phiên bản mua/ma trận/đề, phần chưa sinh và kết quả trước/sau. Có bốn kết quả âm khác nhau, chặn đích ở cả hai chiều trước ID/count/byte/nhánh con. Không coi ảnh hoặc HTML là bằng chứng quyền; điểm gắn liên màn cần P1-7. |

**13 màn và chuẩn giao diện.** Đã đối chiếu P48–52, 201–219 và từng hợp đồng màn với D14–31 và các phần HT/VH/BC/NK. HT qua Tài khoản, đơn, lịch sử/kết quả trên ba nền; VH qua Hỗ trợ/hồ sơ học tập đến đơn/lượt/chấm; BC từ dashboard và chỉ số tới đối chiếu/tệp; NK từ menu/hồ sơ/đơn/lượt/phiên bản câu tới sự kiện/chuỗi và quay lại. Header của từng shell học viên/admin/Android/iOS và bộ component/token hệ thống có ưu tiên hơn khung HTML minh họa. Quyết định “chỉ duyệt layout content chính” được giữ. **0 phát hiện yêu cầu sửa design hoặc sao lại header.**

**Lịch và runner.** Chạy `plan-lint.mjs <snapshot>/plan.md --strict`: 24 task, 7 wave, 129 điểm; 0 lỗi, 0 cảnh báo. Đối chiếu độc lập từng hàng C1 với `pipeline.json`, cạnh thuận/ngược, topo cả hard + soft; không có chu trình khai báo. Đường cứng có ACCESS → MONEY → FLOW → CLIENT → DESK → ROLL → QA. Có lượt ghi chung cho Flyway (cấp số cuối theo head, không sửa migration đã áp dụng; `application.yml:25–40,309–314`), API schema, locale/nav; lối sửa màn đơn lần lượt MONEY → FLOW → DESK, màn lượt EXAM → DESK. Có giới hạn Maven nặng, Compose/cổng, AVD và simulator; các phát hiện nêu trên là phụ thuộc **ngoài đồ thị đã khai** hoặc ngoài bộ kiểm tại lần nhập.

**Nhãn test và mức chứng minh.** So tên/lệnh với `backend/pom.xml:264–285`, workflow backend/web/e2e/Android/iOS, các package script và test hiện có. Maven chọn đích danh `*IT` bằng `-Dtest=… test` có thể chạy lớp đó bằng Surefire; không kết luận nó là unit hoặc bị bỏ chỉ vì tên pha. `-Dit.test=… verify` dùng Failsafe; full `verify` cùng diff snapshot là bằng chứng CI khác. Web-admin/student dùng Vitest, package e2e dùng Playwright, project Chromium và server theo `e2e/playwright.config.ts:35–69`; chứng cứ state/DB/byte không suy từ ảnh. Test đề xuất chưa hiện diện đúng như P26: cần count/ca thực trong lần triển khai. W1/W4 không có kết quả chạy Swift ở vòng tài liệu; P1-4/7 chỉ ra nơi CI/simulator/fixture thật không thay được cho nhau. Không chạy Maven, Vitest, Playwright, emulator, Xcode hay hệ thống sản phẩm.

**Kiểm toàn vẹn.** Kiểm 435 lượt liên kết Markdown, 111 đích phân biệt, theo thư mục **plan nguồn** (gồm fragment); không tìm được đích hỏng. Đối chiếu R-1…9, AC-1…18, D-1…8, 13 mã màn và 24 hợp đồng với nguồn; kiểm cả chiều từ task ra consumer. SHA-256 đọc đầu/cuối lượt, khớp 6/6 bản kê; plan, spec và design trong checkout cũng khớp từng bản snapshot.

| Tệp bất biến trong `.agents/runs/UNI-3010-van-hanh/plan/snapshots/r1/` | SHA-256 |
|---|---|
| READY.json (bản kê) | `8933b7ebbc7989428009a2e4a70daa683a9e093d34eec111f4062958a6d19bfb` |
| plan.md | `84c31ad6eae9c3cf7257e38a6fd1c6f9f55572795d0be260f52edc6de5cefd5b` |
| spec.md | `5dc44e16f549bba1596fd473f7d6c5370a7ea187df952519022aa6964021f941` |
| design.md | `91418f951c183a21431d9cf81880133e7fbbb40eaa150ec02f3131872cdf04d4` |
| pipeline.json | `28c33b89606c583831a9380d182f1010993e3a8a2b0c09d4598b3cc37113adca` |
| verify.json | `8535e11fce3bb169bdada68eabcc98033b516b0027532c0b5ca718e08f088b18` |
| plan-lint.json | `66be9b31493ed93f0a27c6c04acab019bc9ff50a1644ee24e1c904faf5f9166c` |

**Ranh giới kết quả:** bốn blocking thuộc bản kế hoạch. G-LEGAL/G-LIVE là điều kiện mở thật của từng kênh/hành động; G-MAC là điều kiện xác minh trên nền tảng. Không có quyết định nghiệp vụ mới được suy ra từ review. Artefact duy nhất của reviewer là báo cáo này.
