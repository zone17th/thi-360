# Diễn tập nâng cấp và quay lui vận hành

Dùng hai JAR Java 21 (bản đang phát hành và bản ứng viên), Docker Desktop và một thư mục bằng chứng chưa tồn tại. Hai JAR phải khác nhau. Lệnh sau tạo project Compose mới, không công bố cổng và chỉ dùng image có sẵn trên máy:

Script ưu tiên tag local, sau đó tìm image cùng phiên bản tương thích đang được một stack Compose giữ, kể cả stack đã dừng. Mỗi dịch vụ thử chạy bằng image ID với `pull_policy: never` và volume riêng. Không đủ image thì dừng trước khi tạo stack; không cần khởi động, sửa hay dọn các stack khác.

**Hạn cấp bài.** Trước khi mở luồng thu mới, kiểm cấu hình `thi360.operations.business-calendar.years` của năm hiện tại và năm kế tiếp: mỗi năm cần phiên bản, nguồn và danh sách ngày nghỉ. Từ migration `202612031118`, khi khoản thu chính được xác nhận, giao dịch lưu mốc thu, quy tắc và kết quả tính hạn vào `commerce.purchase_grant_clock`. Nếu thiếu năm lịch tại thời điểm nhận, màn phiếu nêu năm thiếu. Đơn cũ chưa có mốc này không được suy ra hạn từ giờ tạo phiếu hoặc giờ trả lời. Đối chiếu bản sao trước/sau restore theo mã đơn, mã lần thu, mốc thu, hạn, quy tắc, bản lịch và năm thiếu; đối chiếu giờ cấp với các dòng quyền mua của chính đơn. Tới hạn mà chưa cấp đủ thì chuyển đối soát. Việc đọc phiếu không phát lệnh cấp hoặc hoàn.

```powershell
python -B scripts/operations-rehearsal/cutover.py --old <old.jar> --new <candidate.jar> --output <thu-muc-moi>
```

Mặc định mỗi JVM có 420 giây để khởi động. Nếu Docker Desktop đang chịu tải, log vẫn tiến triển nhưng hết giờ trước dòng `Started Thi360Application`, giữ kết quả lần thử đó và chạy lại vào thư mục mới với `--boot-timeout 900` (tối đa 1.200 giây). Trình thu ghi `bootTimeoutSeconds` trong `measurement.json`; một tiến trình đã thoát, một migration hoàn tất, hoặc log khởi động một phần đều không được tính là sẵn sàng. Sau khi thu xong, dùng hai bài Node bên dưới để kiểm lại cùng bộ bằng chứng.

**Phục hồi sang cụm PostgreSQL trống.** `pg_dump -Fc` giữ đối tượng trong một database, không tạo các role cấp cụm. Dùng danh mục role đã duyệt của hệ thống để tạo lại role chủ đối tượng, người vận hành và role ứng dụng trước `pg_restore`. Riêng `thi360_audit_maint` phải là `NOLOGIN`; API/worker quay lui không được là thành viên. Khôi phục cả quyền sở hữu và ACL. Bỏ qua chủ sở hữu có thể làm bảng audit thuộc về người chạy restore; thiếu role bảo trì có thể khiến migration audit tiếp theo dừng với `42704`. Giữ thông tin xác thực và backup dữ liệu riêng.

Với **dump fixture** `old.dump` của một lượt diễn tập trước, chạy ca sau trên Docker Desktop. Lấy SHA-256 từ trường `oldDumpSha256` của lượt đã lưu. Lệnh dựng cụm mới, dùng JAR ứng viên để migrate và chạy importer, kiểm cả một archive cố ý thiếu dữ liệu thời hạn, rồi khởi động JAR gốc trên bản sao schema cũ với role chỉ đọc. Kết quả ở `receipt.json`: `restored` cho biết bản dữ liệu nào đã phục hồi được; `stockCold` cho biết riêng từng tiến trình cũ có thực sự khởi động được hay không. Lệnh này không thay hai bài Node ở dưới và không cho phép mở lại ghi.

```powershell
python -B scripts/operations-rehearsal/clock-restore.py --old <old.jar> --new <candidate.jar> --legacy-dump <old.dump> --dump-sha256 <oldDumpSha256> --output <thu-muc-moi>
```

Để chạy bằng Node Test, đặt `ROLL_OLD_JAR`, `ROLL_NEW_JAR`, `ROLL_OUTPUT` tương ứng và chạy `node --test scripts/operations-rehearsal/rehearsal.test.mjs`. Cần `javac` 21 cho chương trình kiểm chạy lại sổ thu; chương trình chạy bộ nhập sổ lấy từ chính JAR ứng viên.

Sau khi lượt thu thập đã ghi cả `measurement.json` và `artifacts.json` và đã dọn project, giữ nguyên đường dẫn JAR và đặt `ROLL_VERIFY_EXISTING=1`. Chạy `node --test scripts/operations-rehearsal/rehearsal.test.mjs scripts/operations-rehearsal/old-writer-fence.test.mjs`: cả hai bài đọc cùng biên nhận, kiểm SHA-256 của JAR, hai dump và gói tệp, không khởi chạy Docker. Nếu lệnh Node trực tiếp hết giờ, kiểm tiến trình Python và chờ thu thập xong trước khi dùng chế độ này. Ghi kết quả hết giờ riêng với kết quả kiểm lại; thiếu biên nhận hoặc không khớp đầu vào thì chưa có kết luận.

Bản cũ tạo schema. Fixture thêm một đơn thu chính 100.000 đồng, thu dư 43.000 đồng, hoàn chính 20.000 đồng và lệnh hoàn 10.000 đồng chưa rõ kết quả. Bản sao trước nâng cấp còn có bài đã chấm thiếu khóa phiên bản kiến thức và hai sự kiện lưu trữ trùng mã trace. Cổng thanh toán thử giữ sổ lệnh ngoài DB.

Sau nâng cấp, fixture ghi một phiên bản điểm mới, một phiếu chưa có liên kết nguồn, tin kèm tệp PNG trong bucket riêng và khoản thu 11.000 đồng. Lần nhập sổ thứ nhất dừng giữa giao dịch; so mốc và dòng nghiệp vụ trước/sau, chạy lại, rồi phát lại hai lần. Hai bản sao được khôi phục vào hai DB riêng: bản cũ so với nguồn cũ; bản ứng viên so với nguồn sau khi có thay đổi. Script sao lưu tệp đính kèm từ MinIO vào `candidate-objects.zip`, kèm SHA-256 của dump, ID chủ/phiếu/tin/tệp, độ dài và mã băm nội dung. Sau đó dừng MinIO nguồn. Khi DB đã khôi phục, script kiểm toàn bộ gói, nạp vào MinIO mới có volume riêng và chưa có bucket nào, đọc lại byte và đối chiếu với DB. Từ chối gói nhầm dump hay tin nhắn, tệp thiếu hoặc sai nội dung. Ca này kiểm tệp thử của phiếu, không sao lưu các bucket khác.

**Không dùng bản sao cũ để thay thế dữ liệu mới đã tiếp nhận.** Nếu đã nhận phiếu, tệp, công bố điểm hoặc ghi nhận khoản thu sau mốc sao lưu, phải giữ bản ứng viên chứa các bản ghi đó, khóa chức năng ghi và đối chiếu trước khi mở lại. Mọi kết quả ở đây là trên dữ liệu thử.

Khi thay đổi phần đọc **Đơn cần chú ý**, có thể kiểm riêng bằng bản sao ứng viên của lần diễn tập trước:

```powershell
python -B scripts/operations-rehearsal/restored_attention.py --evidence <thu-muc-co-measurement-va-candidate.dump> --previous <jar-ung-vien-lan-truoc> --candidate <jar-moi> --output <thu-muc-moi>
```

Lệnh kiểm mã băm của bản sao và JAR trước, phục hồi vào PostgreSQL riêng rồi dùng cùng tài khoản chỉ đọc để so sáu nhóm, số đơn duy nhất và thời điểm của khoản hoàn chưa rõ. Không cần khởi động dịch vụ thanh toán. [Kết quả kiểm trên bản tích hợp](../qa/operations/restored-attention.json) không thay cho lần kiểm khởi động API và worker của JAR dùng để quay lui.

**Tệp đã thu hồi.** Dùng trạng thái đính kèm trong bản dump để chọn byte cần giữ. Tệp `REVOKED` chỉ khôi phục bản ghi và công việc xóa còn chờ; không đọc hay chép byte kể cả khi MinIO nguồn chưa kịp xóa. Tệp còn phải giữ (kể cả tệp cách ly đang gắn với tin) vẫn được kiểm kích thước và SHA, không đổi trạng thái. Ca thử có ba tệp trên cùng tin: một còn hiệu lực, một đã thu hồi chờ xóa và một đã xóa byte. Đối chiếu `objectRecovery.sourceKeys`, `objectRecovery.restoredKeys` và `candidateRecovery.sources.erasureQueue` trước khi dùng bản sao.

Trước khi khôi phục, hai ứng dụng phải dừng, role dùng để khởi động bị thu hồi đăng nhập và không còn phiên. Cổng thanh toán từ chối lệnh gửi mới. DB khôi phục dùng role chỉ đọc riêng cho API và worker. Script so tiền, mã lệnh, số lượt cấp/dùng và catalog với bản gốc, thử ghi trực tiếp và kiểm lại sổ bên ngoài sau khi chạy từng binary. Xem `measurement.json` cùng log của hai role và `artifacts.json` để biết chính xác JAR/image đã đo. Các volume thử được dọn; dump và log giữ trong thư mục bằng chứng.

**Giữ danh sách trước khi khôi phục.** Khi đã dừng writer, thu hồi phiên DB và khóa gửi PSP, dùng role chỉ đọc chụp tất cả lệnh hoàn `PROCESSING` hoặc `UNKNOWN`. Giữ `pending-refunds.json` bên ngoài hai DB, cùng mã buổi diễn tập, giờ khóa, ID hoàn, ID khoản thu, mã yêu cầu gốc và số tiền. Đối chiếu SHA-256 với `fence.queueSha256` trong biên bản trước khi dùng. Thiếu tệp, sai mã băm hay sai mốc thì giữ đóng; không dựng danh sách thay thế từ một bản backup cũ.

Nếu hai ID hoàn ở hai bản ghi dùng cùng mã PSP, giữ cả hai dòng để đối soát, kể cả dòng đã kết thúc trong bản khôi phục. Công cụ tra mã đó một lần. Khi mã và số tiền khớp nhưng không xác định được biên nhận thuộc ID nào, kết quả là `IDENTITY_CONFLICT` / `AMBIGUOUS`. Không cộng số tiền hai lần, không phát lại lệnh và vẫn giữ đóng ghi.

**Đối soát sau khi khôi phục.** Đọc các lệnh còn mở trong từng DB và đối chiếu với danh sách đã chụp; giữ cả lệnh chỉ có ở một bên. Trong fixture, PSP đã nhận 10.000 đồng trước backup và thêm 6.000 đồng sau backup. DB cũ thiếu hẳn dòng thứ hai, DB ứng viên còn ghi `PROCESSING`. Dịch vụ `reconciler` chỉ có khóa tra cứu: tra từng mã gốc, so ID và số tiền, không phát lại. Một lần tra lỗi không loại bỏ các lệnh còn lại. Đọc `reconciliation` trong `measurement.json` cùng log PSP (một lần tra chưa có trước khi gửi, hai mã × hai lần khôi phục). PSP báo `RECEIVED` chỉ xác nhận đã nhận lệnh. Giữ đóng khi thiếu bằng chứng thanh toán cuối, kể cả khi cả hai mã đều tra được; trạng thái DB không thay đổi.

**Nếu bản cũ dừng khi ghi catalog lúc khởi động:** giữ đóng chức năng ghi, tiếp tục tra lệnh chưa rõ bằng mã cũ; không cấp lại quyền ghi để ép khởi động. SQLSTATE 42501 ở phép thử DB chứng minh khóa ghi. Nó không chứng minh bản cũ phục vụ được lượt đọc hay worker đã thực hiện một nhịp. Không mở lại chức năng cho tới khi đã kiểm tra riêng khả năng phục vụ và sổ ngoài khớp.

Trong JAR cũ đã đo, `PermissionCatalogSync.upgradeContentAdminDefaultsOnce` luôn chạy `INSERT ... ON CONFLICT DO NOTHING` vào `shared.system_setting`. PostgreSQL kiểm quyền INSERT ngay cả khi khóa đánh dấu đã tồn tại. Vì vậy thêm khóa vào dump hoặc thử khởi động lại cùng JAR sẽ không khắc phục được. Muốn chọn một bản quay lui khác, kiểm checksum, chạy lại trên bản sao với đúng role chỉ đọc và xác nhận ứng dụng thực sự đọc được dữ liệu trước khi ghi bản đó vào danh sách có thể sử dụng.

Ca worker đã chạy từ trước được đo riêng. Worker khởi động trên một DB rỗng về nghiệp vụ, có đánh dấu catalog; sau khi chặn kết nối vào DB này và ngắt hết phiên, tên kết nối dẫn đến bản sao chỉ đọc. Không cấp quyền ghi nào trên DB chứa đơn. Bằng chứng phải có mã đơn và phương thức hẹn giờ trong cùng lỗi từ chối của PostgreSQL, các dòng sau khi dừng worker phải khớp bản gốc và sổ PSP không nhận lệnh thứ hai. Kết quả này không thay cho việc khởi động lạnh hai tiến trình cũ. Xem `warmRetry`, `restored-worker` và `restored-api` trong cùng báo cáo.

Với replay, chạy `OperationsUpgradeReplayIT` trên PostgreSQL thử. Cổng PSP loopback ghi lệnh trước khi ngắt kết nối; một JVM nhập sổ dừng trước commit, JVM khác chạy lại. Khi đặt `ROLL_EVIDENCE_DIR` tới thư mục trống, kiểm `refund-wire.jsonl` chỉ có một lượt nhận và `commerce-replay.json` giữ đúng mã, số tiền và checkpoint. Phần này không dùng PSP thật.

### Thử một bản quay lui chỉ đọc

Giữ riêng ba JAR: bản nền chưa sửa, bản nâng cấp và bản đọc được build lại từ **cùng mã nền**. Lượt đầu dùng nền `14bb27b9de72801382d209d6fa40f79f467b0f61`; [lượt trên develop](../qa/operations/roll-on-develop.json) dùng `ee6b875531522520dc3c9e43884425b919943c67`. Trong một bản sao sạch của mã nền, build backend bằng Java 21 và lưu JAR đầu tiên; áp `scripts/operations-rehearsal/legacy-catalog-read.patch` từ gốc bản sao rồi build lại bằng cùng toolchain. Bản sửa chỉ đọc dấu nâng cấp đã hoàn thành. Nếu chưa có dấu, ứng dụng vẫn thực hiện quy trình đồng bộ cũ với khóa và lệnh insert chống trùng; không bỏ qua kiểm tra quyền hay chỉnh migration.

Đặt `ROLL_OLD_JAR`, `ROLL_NEW_JAR`, `ROLL_READER_JAR`, `ROLL_OUTPUT` và chạy `node --test scripts/operations-rehearsal/rehearsal.test.mjs`; hoặc truyền `--rollback-reader <reader.jar>` vào lệnh Python ở trên. Công cụ so từng mục trong hai JAR nền: chỉ nội dung `PermissionCatalogSync.class` được khác. Với mã nền nêu trên, hai tiến trình chưa sửa đã bị từ chối. Với JAR khác, phép đo ghi trạng thái thực tế: API đọc dữ liệu đã khôi phục, worker chạy một nhịp nhưng bị chặn ghi, hoặc bị từ chối ngay ở bước kiểm catalog. Lỗi khởi động khác làm hỏng lượt thử. Hai tiến trình của bản đọc dùng cùng DB đã restore, cùng tài khoản không được ghi và cùng mạng nội bộ. Phép đọc đối chiếu giao diện tối với phiên bản 37 ghi trong fixture trước backup để phân biệt với cấu hình mặc định. Worker phải thực sự thử xử lý đúng đơn và bị PostgreSQL từ chối. Sau khi dừng từng tiến trình, so lại catalog, dữ liệu nghiệp vụ và sổ PSP bên ngoài. Đặt `ROLL_VERIFY_EXISTING=1` và chạy `old-writer-fence.test.mjs` để kiểm lại báo cáo và checksum mà không dựng lại stack.

Kết quả phục vụ đọc gắn với SHA-256 của **bản đọc** trong `artifacts.json`. Không thay SHA của JAR lịch sử bằng SHA này; không mở ghi khi lệnh hoàn còn `UNKNOWN`.

**Nếu cả API và worker dừng ở `PermissionCatalogSync.upgradeContentAdminDefaultsOnce`.** Đối chiếu SHA-256 của JAR đang quay lui với `artifacts.inputs.old` và kiểm nguyên nhân trong từng log. Với JAR nền dựng từ `ee6b87553152`, bytecode gọi `JdbcTemplate.update` cho dấu nâng cấp **trước khi đọc hoặc rẽ nhánh**. Dấu đã có trong bản sao vẫn không đủ: PostgreSQL kiểm quyền INSERT trước khi xử lý `ON CONFLICT DO NOTHING`. Thuộc tính `thi360.identity.permission-sync.lock-timeout` chỉ đổi thời gian chờ khóa. Giữ quyền chỉ đọc và cổng chi ở trạng thái đóng. Trước lần phát hành kế tiếp, diễn tập lại bằng đúng JAR sẽ được dùng khi quay lui; chỉ ghi nhận nó đạt sau khi cả hai tiến trình khởi động lạnh trên bản khôi phục. [Kết quả kiểm JAR và lượt chạy](../qa/operations/roll-stock-catalog.json).

Các lệnh trên luôn kiểm **chính JAR truyền qua `--old` / `ROLL_OLD_JAR`**. API phải khởi động lạnh và đọc đúng bản khôi phục; worker phải khởi động lạnh, thử đúng đơn và bị chặn ghi. Nếu thiếu một trong hai, cả hai bài Node báo lỗi. Khi phép đo và thu dọn hoàn tất nhưng JAR gốc không đạt, Python lưu `artifacts.json`, `measurement.json`, log từng tiến trình và trả mã **3**. Dùng các tệp đó để chẩn đoán; bản đọc thay thế đạt cũng không làm JAR gốc đạt. Mã 0 chỉ xác nhận buổi diễn tập, không mở lại ghi khi còn lệnh chưa rõ.

Nếu cần giữ dữ liệu đã nhận sau mốc nâng cấp, đặt thêm `ROLL_CHECK_CANDIDATE_READ=1` (Python: `--check-candidate-read`). Script khởi động chính API ứng viên bằng role chỉ đọc trên `candidate_copy`, đọc cấu hình đã lưu, dừng API và so lại dữ liệu đã tiếp nhận cùng sổ PSP. Phép đọc công khai này kiểm khả năng khởi động của JAR; không kiểm phiên đăng nhập nghiệp vụ. Mã trả về của phép kiểm không phải lệnh mở lại dịch vụ thanh toán.

Tiến trình API chỉ dùng profile `api`. Tác vụ định kỳ xóa bằng chứng hết hạn chạy ở profile `worker`; có thể dừng riêng trước khi chụp bản sao bằng `thi360.support.evidence.retention-enabled=false`. Thiết lập này không thay thế việc thu hồi quyền ghi ở DB.

**Chọn JAR quay lui theo checksum.** [Diễn tập bằng hai JAR độc lập](../qa/operations/roll-staged-predecessor.json) đã kiểm đường nâng từ bản tiền nhiệm có vá catalog (`d6e57dc1e7c0…`) sang ứng viên (`3183bbf2a6ac…`). Với đúng cặp này, migration tăng từ 84 lên 111; sau restore, API đọc lại cấu hình phiên bản 37 và worker không ghi được đơn. Sổ PSP vẫn ghi nhận hai lệnh 10.000 và 6.000 đồng. Cả hai bản restore đều phải **giữ đóng**, tiếp tục tra mã cũ, không gửi lại.

Trước một lần nâng cấp, đối chiếu toàn bộ SHA-256 của **chính JAR đang chạy** với biên nhận. Nếu hệ thống còn dùng bản lịch sử `907eccca80e4…`, không chọn đường quay lui ở trên: API và worker của bản đó đều không khởi động lạnh với tài khoản chỉ đọc. Bản vá chỉ thay một lớp nhưng là JAR khác; không thay nó vào bước nghiệm thu sau sự cố. Muốn dùng bản đã vá làm tiền nhiệm, phải đưa nó qua quy trình phát hành riêng và kiểm lại bản thực tế trước lần nâng cấp. Diễn tập này không thực hiện bước phát hành đó.

Kiểm riêng **cả API lẫn worker**: nếu chỉ API đã lên bản vá, biên nhận của cặp đã diễn tập không áp dụng cho worker. Lấy bản sao JAR từ từng vai trò trong kiểm kê của đợt phát hành, JAR ứng viên và thư mục bằng chứng nguyên bản của buổi diễn tập hai JAR. Từ gốc repo chạy:

```powershell
node scripts/operations-rehearsal/verify-rollback-inventory.mjs --api <api-dang-chay.jar> --worker <worker-dang-chay.jar> --candidate <ung-vien.jar> --evidence <thu-muc-bang-chung>
```

Lệnh kiểm từng checksum rồi đọc lại dump, queue, sổ PSP và log bằng hai bài kiểm của buổi diễn tập. Không gọi Docker hay backend. Nếu thiếu dữ liệu hoặc một vai trò lệch bản, lệnh trả mã khác 0; giữ đóng. Mã 0 chỉ xác nhận phương án **đọc** cho các JAR đã đối chiếu. Không dùng một bản sao lấy từ API đại diện cho cả hai vai trò.

[Đối chứng bằng JAR thật của buổi diễn tập](../qa/operations/roll-inventory.json): cặp đã vá đạt kiểm đọc; đổi riêng worker về JAR lịch sử bị từ chối.

### Diễn tập bản vá tương thích trước khi nâng cấp

Nếu cần đi từ JAR lịch sử qua bản vá catalog rồi mới lên ứng viên, dùng cả ba JAR trong **một** project diễn tập mới. `--bootstrap-stock` là bản lịch sử tạo schema; `--old` là bản tiền nhiệm dự kiến cho cả API và worker khi quay lui. Công cụ kiểm hai gói đầu chỉ khác đúng lớp đồng bộ catalog. Nó dừng bản lịch sử và thu hồi đăng nhập của role khởi tạo riêng, rồi chạy hai vai trò của bản vá trên **cùng DB nguồn đã có đơn và lệnh hoàn chưa rõ**. Cả hai chỉ được đọc, không nhận credential gửi PSP. Chỉ sau khi đọc đúng cấu hình, quan sát worker bị từ chối ghi đúng đơn, đối chiếu DB/sổ PSP và dừng hết hai vai trò mới chụp bản cũ và chạy nâng cấp.

```powershell
python -B scripts/operations-rehearsal/cutover.py --bootstrap-stock $historicalJar --old $stagedJar --new $candidateJar --check-candidate-read --boot-timeout 900 --output $freshEvidence
node scripts/operations-rehearsal/verify-rollback-inventory.mjs --bootstrap-stock $historicalJar --api $apiPredecessorJar --worker $workerPredecessorJar --candidate $candidateJar --evidence $freshEvidence
```

Kiểm `measurement.json:preUpgradeCompatibility`: checksum JAR đo **trong container** và checkpoint trước/sau của cả hai vai trò; đối chiếu thêm checksum của API/worker khởi động sau restore. Không dùng biên nhận cũ hai JAR để chứng nhận bước bàn giao ba JAR. Nếu kiểm kê đợt phát hành vẫn còn JAR lịch sử ở một vai trò, đường quay lui đã diễn tập không áp dụng. Giữ tính năng ghi đóng khi vẫn còn khoản chưa rõ; kiểm kê hoặc đưa bản vá lên môi trường thật là quyết định phát hành riêng.

Worker chỉ thử lại đơn `PAID` trong 30 phút sau `paid_at`. Sau khi đóng mọi đường ghi và chụp các bản sao, kiểm worker trên DB khôi phục trước khi dành thời gian cho hai API chỉ đọc. Xem `retryWindows.restored` và `retryWindows.warm_cycle`: cùng ID và giờ thanh toán gốc, kèm tuổi đơn ở từng lần thử. Nếu đơn đã quá hạn, ghi nhận lượt chưa đạt và chạy lại trên fixture mới. Không sửa giờ của đơn trong backup và không kéo dài cửa sổ của sản phẩm.

Để biết phép đối soát có phát hiện hai lệnh cùng mã hay không, chạy `node scripts/operations-rehearsal/lost-ack-control.mjs <thu-muc-bang-chung>` sau diễn tập. Lệnh dùng lại image đã có, mở hai bộ nhận thử độc lập, chỉ dùng loopback trong container. Cả hai đều ghi lệnh trước khi phía gọi mất phản hồi. Khi fixture cố ý gửi lại, mã gốc phải trả 409 và phép đối soát phải từ chối sổ; khi giữ nguyên một lệnh, mã gốc phải trả 200 ở cả hai lần tra. Kiểm hành vi gửi lại của backend bằng `OperationsUpgradeReplayIT` riêng.
