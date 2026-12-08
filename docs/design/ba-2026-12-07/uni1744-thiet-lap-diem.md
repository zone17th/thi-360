# UNI-1744 · Thiết lập điểm theo từng cấu trúc bài thi.docx (uniworkos doc 01M9773R2MMD79DYD02SGT6FV6, trích 07/12/2026, view only)

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Thiết lập điểm theo cấu trúc bài thi

Yêu cầu phát triển mới   •   Đặc tả nghiệp vụ V1

Sau khi hoàn tất cấu trúc, quản trị viên thiết lập biểu điểm cho bài đang soạn. Khi chọn mẫu đề, hệ thống nạp biểu điểm phù hợp với kỳ thi, phiên bản cấu trúc, phạm vi và môn. Khi tạo bài luyện tùy chỉnh, quản trị viên có thể thay điểm hoặc phương pháp chấm trên bản nháp của bài đó.

Bỏ hoàn toàn thiết lập điểm tại ngân hàng câu hỏi. Cùng một câu đúng/sai, học viên trả lời đúng 3 trong 4 ý có thể được 0,5 điểm ở THPTQG, 3 điểm thô ở V-SAT và 0 điểm ở TSA theo quy ước phòng luyện.

Thành phần

Sau thay đổi

Ngân hàng câu hỏi

Quản lý nội dung, dạng câu, ngữ liệu, câu con/ý, đáp án và biến thể đáp án được chấp nhận. Một câu có thể dùng trong nhiều bài có biểu điểm khác nhau.

Cấu trúc tổng quan và ma trận

Tiếp tục quản lý số câu, số ý, phần, môn, nhánh và quy tắc lấy ngẫu nhiên. Cột Điểm hiển thị kết quả tính hoặc “Chưa thiết lập”, kèm liên kết đến dòng điểm tương ứng.

Thiết lập điểm của bài

Là nơi duy nhất thiết lập điểm áp dụng cho bài: mức điểm, điểm từng ý, đúng một phần, quy đổi, band và làm tròn. Nạp từ mẫu hoặc nhập trực tiếp vào bản nháp bài.

Kết quả

Hiển thị đúng phạm vi đã làm và được chấm. Điểm luyện tập, điểm thô và điểm theo mô hình chuẩn hóa có nhãn riêng.

Ảnh danh mục liệt kê 10 loại. Bản đặc tả đối chiếu cả BCA, HSA, QDA, TSA, V-ACT và năm tệp theo môn gồm SP2E, SPT, THPTQG, H-SCA, V-SAT. Năm ghi trong tài liệu dùng để phân biệt phiên bản mẫu. Người tạo bài không phải nhập thêm năm.

Áp dụng cho bài full, bài theo phần, theo môn và luyện chủ đề. Với bộ bán gồm nhiều bài thi riêng, mỗi bài có biểu điểm và kết quả riêng. Chỉ đưa phần tự động có đủ đáp án vào phạm vi chấm V1.

Gỡ trường Điểm ở câu đơn, câu cha, câu con và từng ý trên màn hình tạo, sửa, xem, sao chép và nhập hàng loạt. API và mẫu xuất/nhập câu hỏi mới chỉ xử lý dữ liệu câu hỏi, đáp án và phân loại. Tệp nhập cũ có cột điểm vẫn nhập được: bỏ qua cột này và thông báo trong kết quả nhập. API ghi trực tiếp có trường điểm trả lỗi rõ tên trường.

Thiết lập điểm theo cấu trúc bài thi     •     1

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Luồng đề xuất: Thông tin chung → Cấu trúc và ma trận → Thiết lập điểm → Thông tin bán → Kiểm tra và xem trước → Công bố. “Tiếp tục” lưu bản nháp một lần. Quản trị viên vẫn có thể kiểm tra nhanh khi đang chỉnh cấu trúc.

Thao tác

Hành vi cần triển khai

Mở lần đầu

Hiển thị tên mẫu, phiên bản cấu trúc, môn/phạm vi và nguồn biểu điểm. Nạp theo cấu trúc thực tế. Bài tự tạo chưa có mẫu hiển thị cây phần/môn có sẵn và cho đặt quy tắc chung để khởi tạo.

Chọn phần hoặc môn

Dùng lại cây cấu trúc và thứ tự đã thiết lập. Mỗi dòng hiển thị tên nhóm, dạng câu, số câu × số ý, đơn vị chấm, quy tắc, điểm tối đa tính được, nguồn và trạng thái. Mở dòng để sửa.

Phân bổ điểm

Nhập điểm cho một đơn vị hoặc nhập tổng điểm nhóm và chọn chia đều khi nhóm đồng nhất. Hệ thống tính chiều còn lại. Với các đơn vị khác trọng số, tách dòng hoặc dùng bảng mức điểm.

Điều chỉnh hoặc khôi phục

Cho sửa toàn bài, một môn/phần hoặc một nhóm. Dòng bị sửa gắn nhãn “Tùy chỉnh”. Khôi phục mặc định hiển thị phạm vi và giá trị sắp thay, chỉ áp dụng sau xác nhận.

Chấm thử tại bước điểm

Chọn môn/nhánh, nhập đáp án mẫu hoặc số ý đúng cho một câu. Xem điểm theo từng dòng, lý do và tổng. Dùng cùng bộ xử lý với chấm thi thật.

Tiếp tục hoặc thoát

Tiếp tục kiểm tra và lưu bước, lỗi chỉ rõ dòng cần sửa. Lưu nháp và thoát giữ cả cấu hình đang thiếu. Khi quay lại bước, giữ các dòng đã chỉnh và vị trí đang làm.

Ảnh SP2E Toán 2026 đang cho nhập 25 / 5 / 10 câu và 6,25 / 1,25 / 2,50 điểm trên cùng bảng. Giữ ô số câu ở bước cấu trúc. Chuyển thao tác sửa điểm sang bước mới. Khi chưa xác nhận cách chấm 5 câu nhiều đáp án, vẫn hiển thị tổng tham khảo 10 và đánh dấu đúng dòng cần bổ sung.

Nếu tăng từ 10 lên 12 câu trong nhóm 0,25 điểm/câu, hiển thị thay đổi từ 2,50 lên 3,00 và tổng mới. Nếu nhóm đã cố định tổng 2,50 thì giữ tổng, hiển thị mức chia mới và độ chính xác để quản trị viên xác nhận. Không âm thầm lấy điểm từ nhóm khác để bù.

Thiết lập điểm theo cấu trúc bài thi     •     2

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Kiểu chấm

Cách khai báo và tính điểm

Đúng trọn câu

Nhập điểm tối đa cho câu hoặc câu con; điểm sai và bỏ trống theo mẫu. Đáp án chuẩn lấy theo phiên bản câu được giao.

Cộng từng ý / mục ghép

Nhập điểm từng ý hoặc áp dụng cùng điểm cho mọi ý. Tổng điểm câu bằng tổng điểm các ý đã đạt. Câu mẹ là ngữ liệu chung chỉ dùng để nhóm câu.

Bảng mức theo số ý đúng

Khai báo mức từ 0 đến đủ số ý. Ví dụ, V-SAT dùng 0 / 1 / 2 / 3 / 6. Số ý của câu phải khớp với bảng đã chọn.

Đúng toàn bộ / nhiều đáp án

Có thể yêu cầu đúng tất cả vị trí mới được điểm. Nếu cho một phần, khai báo riêng chọn đúng một đáp án, chọn thiếu, đủ tập đúng, chọn lẫn sai và bỏ trống. Mỗi kết quả trả lời phải khớp duy nhất một mức.

Điền đáp án

Ngân hàng cung cấp đáp án và dạng nhập. Trường hợp cần quy tắc số, dùng định dạng, đơn vị, làm tròn hoặc các biến thể được duyệt cho câu/mẫu. Phân biệt làm tròn đáp án với làm tròn điểm cuối.

Quy đổi và band

Thiết lập bảng quy đổi/band trên bài hoặc nạp từ mẫu biểu điểm. Lưu điểm gốc và phiên bản bảng; kiểm tra thang, mốc biên và khoảng trống. Chỉ áp dụng cho đúng phạm vi đã duyệt.

Phần chưa hỗ trợ

Gắn “Ngoài phạm vi chấm V1” cho tự luận, nói hoặc viết cần chấm tay. Có thể xuất bản riêng phần tự động, ghi rõ mẫu số của phần đó. Nếu toàn bộ bài cần chấm tay, không mở dưới dạng bài chấm tự động.

Mỗi vị trí lấy đúng một quy tắc từ biểu điểm của bài theo thứ tự: vị trí/nhóm → phần/môn → quy tắc chung của bài. Nếu đã dùng mẫu, các giá trị mặc định được nạp vào bản nháp của bài. Thiếu quy tắc ở cả ba cấp thì báo lỗi tại nhóm và chặn công bố kết quả có điểm; không tự gán 0 hoặc 1 điểm.

Khi sinh đề, gắn mã vị trí hoặc nhóm với câu thực tế được chọn và giữ liên kết khi đảo thứ tự. Chấm dựa trên đáp án của câu được giao và quy tắc tại vị trí đó. Thay một câu bằng câu khác cùng cấu trúc ý vẫn giữ điểm tối đa của vị trí.

Dùng số thập phân với độ chính xác đủ cho điểm thành phần như 0,125. Cộng điểm trước, làm tròn ở cấp và số chữ số đã cấu hình. Band ghi rõ lấy trên điểm trước hay sau làm tròn. Không có quy tắc quy đổi thì dùng kết quả thô đã xác định.

> BA chốt 08/12 (UNI-3077): không làm tròn điểm cuối, cho mọi kỳ thi. Điểm cuối là tổng chính xác của điểm thành phần, chỉ bỏ số 0 thừa ở cuối; band lấy trên đúng điểm đó. Biểu điểm bỏ thiết lập số chữ số lẻ, cách làm tròn và "band trước/sau làm tròn".

Thiết lập điểm theo cấu trúc bài thi     •     3

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Các giá trị dưới đây lấy theo năm ảnh biểu điểm theo thứ tự người dùng cung cấp. “Theo tài liệu” là căn cứ để khởi tạo bản nháp sản phẩm; các mục ghi thiếu dữ liệu cần quyết định của chuyên môn.

Mẫu

Cấu hình nạp và điều kiện

BCA

Thang tham chiếu 100: tự luận Văn 25; phần tự động 75 gồm Toán 35, Sử 10, Anh 15 và một môn tự chọn 15. Trên cấu trúc 35 / 10 / 20 / 15 câu tương ứng, mức chia đều là 1 / 1 / 0,75 / 1. Chỉ tính mã CA đã chọn. V1 báo điểm trắc nghiệm trên 75. Ảnh chưa nêu trừ điểm sai/bỏ trống hoặc làm tròn câu ngắn: yêu cầu xác nhận quy tắc luyện trước khi công bố điểm.

> BA chốt 08/12 (UNI-3077): câu sai và câu bỏ trống của BCA được 0 điểm, đây là quy tắc chính thức; dòng mặc định mang nguồn "theo tài liệu".

HSA

3 phần × 50 = 150. Mỗi câu đơn hoặc câu con trả lời đúng được 1 điểm; sai và bỏ trống 0. Phần 3 lấy điểm Tiếng Anh hoặc 3 trong 5 môn Khoa học theo lựa chọn. Với cấu trúc 17 + 17 + 16, câu đơn bị bỏ khi sinh đề nằm ngoài cả tử số và mẫu số; tổng phần vẫn là 50.

QDA

3 phần, tối đa 50 điểm/phần, tổng 150. Chỉ cộng phần 3 của mã QĐ01–QĐ04 hoặc QĐ05 mà học viên chọn. Mã và môn lấy theo global list. Điền đáp án phải đúng giá trị, hỗ trợ số nguyên, phân số tối giản và thập phân dấu phẩy theo cấu hình. Nạp 1 điểm/câu cho cấu trúc 50 câu/50 điểm chia đều.

TSA

Quy ước phòng luyện: Toán 40, Đọc hiểu 20, Khoa học 40, tổng 100. Câu đúng 1, sai/bỏ trống 0; từng câu con tính độc lập. Với đúng/sai nhiều ý hoặc kéo thả trong một câu, phải đúng toàn bộ ý/vị trí mới được 1 điểm.

V-ACT

120 câu. Có 4 thành phần tính điểm dù sơ đồ bài thi có 3 phần chính: Tiếng Việt, Tiếng Anh, Toán, Tư duy khoa học, mỗi thành phần 30 câu / tối đa 300; tổng 1.200 theo IRT. Chưa có mô hình và tham số hiệu chuẩn phù hợp thì chỉ xuất kết quả đếm đúng theo thành phần hoặc thang luyện được duyệt; không gắn nhãn IRT và không tự nhân 10.

Với bài theo môn/phần, chỉ nạp các dòng thuộc phạm vi đã tạo. Ví dụ, bài HSA chỉ luyện Toán 10 câu theo mẫu 1 điểm/câu cho kết quả trên 10; nếu cần thang khác, người tạo bài khai báo quy đổi riêng.

Thiết lập điểm theo cấu trúc bài thi     •     4

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Các môn trong bảng có cấu hình độc lập dù một số môn cùng dùng một bộ giá trị. Khi thay đổi một môn trên bản nháp, những môn còn lại giữ cấu hình của chúng.

Môn / phiên bản nguồn

Điểm và xử lý V1

Toán · minh họa 2025

Phần I: 12 câu × 0,25 = 3. Phần II: 4 câu đúng/sai × 4 ý × 0,25 = 4. Phần III: 6 câu trả lời ngắn × 2 ý × 0,25 = 3. Mỗi ý của câu trả lời ngắn được chấm riêng.

Toán · cấu trúc 2026

40 câu gồm 25 lựa chọn (20 một đáp án + 5 nhiều đáp án), 5 câu dùng dữ liệu chung và 10 câu trả lời ngắn. Ảnh giao diện gợi ý 6,25 / 1,25 / 2,50. Có thể nạp làm thang luyện 10; cách cho điểm một phần đối với nhóm 5 câu cần được xác nhận.

Ngữ văn · minh họa 2025

Đọc hiểu 30 × 0,2 = 6; bốn văn bản trong đề minh họa đạt tối đa 1,4 / 1,4 / 1,6 / 1,6. Phần viết 4 điểm lưu tham chiếu; kết quả V1 ghi “Đọc hiểu …/6”.

Ngữ văn · cấu trúc 2026

Theo bảng đối chiếu trong tệp: 20 câu đọc hiểu, viết đoạn và viết bài. Nạp phạm vi đọc hiểu; điểm phần dùng giá trị của đúng phiên bản đã duyệt. Tránh dùng lại mức 6 điểm của năm 2025.

Vật lí, Hóa học, Sinh học, Lịch sử · mẫu 2025

10 câu lựa chọn × 0,2 = 2; 5 câu đúng/sai × 4 ý × 0,2 = 4; 5 câu ghép × 4 mục × 0,2 = 4. Chấm từng ý/mục độc lập.

Lí, Hóa, Sinh và Sử · cấu trúc 2026

Lí/Hóa/Sinh dùng 16 lựa chọn + 4 đúng/sai + 8 ngắn; Sử dùng 26 lựa chọn + 6 đúng/sai. Nạp nhóm theo cấu trúc. Chờ xác nhận biểu điểm từng môn nếu phiên bản mới thiếu quy định.

Địa lí · 2026

16 lựa chọn × 0,25 = 4; 4 đúng/sai × 4 ý × 0,25 = 4; 8 câu ngắn × 0,25 = 2. Tổng 10.

Tiếng Anh · 2026

50 lựa chọn. Tệp chia đều 0,2 điểm/câu để thống kê. Đánh dấu quy ước luyện tập khi nạp.

Giáo dục kinh tế và pháp luật · mã 473

26 lựa chọn tối đa 5,2; 6 câu đúng/sai tối đa 4,8. Suy ra 0,2/ý nếu chia đều; cần xác nhận cách chấm một phần trước khi sử dụng.

> BA chốt 08/12 (UNI-3077): câu Đúng/Sai chấm theo bảng đếm ý đúng như THPTQG, quy về 0,8 điểm/câu: 0 / 0,08 / 0,2 / 0,4 / 0,8 cho 0–4 ý đúng. Mẫu SP2E_ECON_LAW_2026 đã đổi theo bảng này.

Nguồn: tệp SP2E (2025+2026), mục 1.3 từng môn và bảng đối chiếu cấu trúc 2026; ảnh Cấu trúc tổng quan SP2E Toán cho giá trị đang hiển thị trong sản phẩm.

Thiết lập điểm theo cấu trúc bài thi     •     5

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Nạp từ mục “Cách tính điểm” của từng môn theo mã đề tham khảo 075. Tệp mang tên 2025 nhưng có các cấu trúc Tin, GDKT&PL và hai định hướng Công nghệ ghi 2026. Ưu tiên phiên bản cấu trúc của môn đã chọn.

Môn

Điểm tối đa các phần theo thứ tự

Mẫu số V1¹

Toán

4 lựa chọn + 2 đúng/sai + 1 trả lời ngắn + 3 tự luận

Vật lí, Sinh học, Địa lí

3 lựa chọn + 3 đúng/sai + 1 trả lời ngắn + 3 tự luận

7 mỗi môn

Hóa học

5 lựa chọn + 2 đúng/sai + 1 trả lời ngắn + 2 tự luận

Ngữ văn

3 đọc hiểu trắc nghiệm + 2 viết đoạn + 5 viết bài

Tiếng Anh

4,5 kiến thức ngôn ngữ + 2,5 đọc + 1 cấu tạo từ + 2 viết

Lịch sử, Tin học

5 lựa chọn + 2 đúng/sai + 3 tự luận

7 mỗi môn

GDKT&PL

4 lựa chọn + 3 đúng/sai + 3 tự luận

Công nghệ công nghiệp, Công nghệ nông nghiệp

4 lựa chọn + 2 đúng/sai + 1 trả lời ngắn + 3 tự luận

7 mỗi môn

¹ Mẫu số trên giả định các câu trả lời ngắn hoặc điền từ có đáp án và cách so khớp đủ để máy chấm. Khi chỉ triển khai một phần nhỏ hơn, mẫu số tính trên đúng phần được giao. Thang tham chiếu của mỗi môn trọn vẹn là 10.

Câu lựa chọn thường được 0,25 điểm/câu; riêng phần đọc hiểu Ngữ văn có 10 câu × 0,3 = 3. Các phần trả lời ngắn trong bảng dùng 0,25 điểm/câu đúng; phần cấu tạo từ tiếng Anh có 4 câu × 0,25 = 1.

Với câu đúng/sai 4 ý, số ý đúng 0 / 1 / 2 / 3 / 4 tương ứng 0 / 0,1 / 0,25 / 0,5 / 1 điểm. Bảng thống kê có chỗ dùng 0,25/ý để phân loại kiến thức. Dùng mục 1.3 của môn để chấm bài.

Riêng Tin học, phần II tính một câu chung và một câu thuộc định hướng học viên chọn. Quy tắc phải gắn theo nhánh thực làm kể cả khi bản cấu trúc có lưu sẵn nhiều phương án.

Học viên làm đúng toàn bộ phần tự động của SPT Hóa học nhận 8/8 phần đã làm. Hai điểm tự luận hiển thị trong thông tin cấu trúc tham chiếu. Band của bài đủ 10 điểm chỉ dùng được cho phần đã làm khi có bảng quy đổi riêng được duyệt.

Thiết lập điểm theo cấu trúc bài thi     •     6

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Bảng áp dụng cấu trúc từ 2025 trong tài liệu THPTQG. TN là trắc nghiệm chọn một đáp án, Đ/S là đúng/sai, TLN là trả lời ngắn. Thang trọn vẹn 10 điểm/môn.

Môn

Phân bổ và quy tắc mặc định

Toán

12 TN × 0,25 = 3; 4 Đ/S tối đa 4; 6 TLN × 0,5 = 3.

Vật lí, Hóa học, Sinh học, Địa lí

18 TN × 0,25 = 4,5; 4 Đ/S tối đa 4; 6 TLN × 0,25 = 1,5.

Lịch sử, GDKT&PL, Công nghệ công nghiệp và Công nghệ nông nghiệp

24 TN × 0,25 = 6; 4 Đ/S tối đa 4. Cấu hình được nạp độc lập cho từng môn/định hướng.

Tin học

24 TN × 0,25 = 6. Ngân hàng cấu trúc có 6 câu Đ/S, học viên thực làm 4 theo nhánh đã chọn, tối đa 4 điểm. Toàn bài chấm 28 câu.

Tiếng Anh

40 TN × 0,25 = 10. Nếu giữ 6 nhóm của đề minh họa, số câu 6 / 6 / 5 / 5 / 8 / 10 tương ứng 1,5 / 1,5 / 1,25 / 1,25 / 2 / 2,5 điểm.

Ngữ văn

Đọc hiểu 5 câu tự luận tối đa 4; phần viết 2 bài lần lượt tối đa 2 và 4. Cả hai phần cần chấm tay. Giữ cấu trúc tham chiếu, chưa công bố điểm tự động cho môn này trong V1.

Số ý đúng

Điểm câu

0,1

0,25

0,5

Đếm số nhận định mà học viên đánh dấu khớp đáp án. Mỗi ý được bỏ trống không phải là một đáp án “Sai”. Mẫu chấm phải xử lý bỏ trống tách biệt với việc chủ động chọn Sai.

Cùng một câu trả lời ngắn được đặt đúng vào nhóm phù hợp ở hai đề: khi làm đúng ở Toán THPTQG nhận 0,5 điểm; ở Vật lí THPTQG nhận 0,25 điểm. Đổi mức điểm trong bản nháp Vật lí không tác động câu gốc, đề Toán hay lượt đã nộp.

Thiết lập điểm theo cấu trúc bài thi     •     7

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Môn

Giá trị khởi tạo và phạm vi

Toán, Vật lí, Hóa học, Sinh học

Mỗi môn có 25 + 5 + 10 câu. Tài liệu quy ước chia đều 0,25/câu để luyện tập: 6,25 + 1,25 + 2,50 = 10. Kết quả cuối lấy lẻ đến 0,1 theo tài liệu. Chấm riêng 5 câu con nhóm dữ liệu chung.

Câu nhiều đáp án trong bốn môn trên

Câu 21–25: chọn duy nhất một phương án và phương án đó đúng được nửa điểm câu (0,125 trên thang luyện); chọn đủ và chính xác được 0,25. Chọn lẫn sai hoặc chọn nhiều đáp án đúng nhưng còn thiếu phải có quy tắc được duyệt.

> BA chốt 08/12 (UNI-3077), áp cho câu nhiều đáp án H-SCA: chỉ chọn đúng một phương án và phương án đó đúng được nửa điểm; chọn đủ các phương án đúng được điểm tối đa; mọi trường hợp khác (chọn thiếu từ hai phương án đúng trở lên, chọn lẫn sai) được 0. Nhóm nhiều đáp án của SP2E Toán 2026 vẫn không có mức mặc định, người soạn tự nhập.

Ngữ văn

20 câu đọc hiểu và 2 bài viết. Chưa có điểm từng phần. V1 cho làm đọc hiểu, báo số đúng trên 20 hoặc dùng biểu điểm luyện riêng đã khai báo.

Tiếng Anh

V1 hỗ trợ Nghe 35, Đọc 40. Tài liệu chưa cho trọng số kỹ năng; Nói chưa có đề mẫu, Viết ngoài V1. Báo số đúng từng kỹ năng hoặc dùng thang luyện phù hợp. Không suy ra điểm đủ bốn kỹ năng.

Mỗi môn độc lập, tối đa 150 điểm thô. Áp dụng cho Toán, Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí, Tiếng Anh và Ngữ văn. Mỗi phần chọn đúng biểu điểm theo bảng dưới.

Phần

Đơn vị, cách chấm

Tối đa

I. Đúng/sai

9 câu × 4 ý. Từng câu: đúng 0 / 1 / 2 / 3 / 4 ý nhận 0 / 1 / 2 / 3 / 6 điểm.

II. Trắc nghiệm nhóm

6 câu dùng chung dữ kiện, mỗi câu trả lời đúng 6 điểm; không cộng điểm cho dữ kiện.

III. Ghép hợp

5 câu × 4 mục, mỗi mục ghép đúng 1,5 điểm; mỗi câu tối đa 6.

IV. Trả lời ngắn / bài viết

7 môn có 5 câu × 6 điểm (tiếng Anh điền chỗ trống). Riêng Ngữ văn có 1 bài viết cần chấm tay.

V-SAT Ngữ văn V1 công bố kết quả ba phần tự động trên 120 điểm. Ví dụ, nếu đạt 90 điểm, kết quả ghi “90/120 – phần chấm tự động”. Thang 150 chỉ là thông tin của toàn môn trong trường hợp này.

Thiết lập điểm theo cấu trúc bài thi     •     8

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Kiểm tra từng phương án có thể giao cho học viên, bao gồm mã QDA/BCA, nhánh HSA và định hướng Tin học. Mỗi vị trí đang chấm cần đúng một quy tắc, đúng số ý, có đáp án phù hợp và điểm tối đa tính được. Tổng tối đa các thành phần phải bằng tổng của phương án đang xét.

Từ cấu trúc mặc định, đánh dấu từng dòng “Theo tài liệu”, “Quy ước luyện tập” hoặc “Chưa đủ quy tắc”. Quy ước đã được chấp nhận có thể dùng cho bài luyện và phải giữ nhãn ở phần xem trước/kết quả. Thiếu quy tắc chặn công bố điểm ở phạm vi đó; cho lưu nháp, bổ sung quy tắc luyện hoặc chỉ công bố số câu đúng nếu dòng sản phẩm cho phép.

Kiểm tra điểm nhập, thứ tự và giới hạn từng mức, số câu thực làm, giới hạn tối đa, khoảng band không chồng lấn, áp dụng duy nhất ở biên. Nếu thiếu dữ liệu IRT hoặc quy đổi, không cho chọn chế độ xuất điểm tương ứng. Phản hồi phải nêu môn, phần, nhóm và cách khắc phục.

Đổi thứ tự nhóm giữ nguyên quy tắc theo mã nhóm. Thêm, xóa, tách nhóm, đổi dạng hoặc số ý thì hiện chênh lệch cũ/mới và trạng thái “Cần kiểm tra lại” cho dòng bị ảnh hưởng. Mọi dòng tùy chỉnh hợp lệ khác được giữ lại. Khi đổi hẳn mẫu/môn, cho xem trước phần sẽ thay và xác nhận.

> BA chốt 08/12 (UNI-3077): dòng "Cần kiểm tra lại" chặn công bố như dòng chưa đủ quy tắc, tới khi người soạn bấm "Đã kiểm tra" và lưu.

Bước kiểm tra cuối hiển thị thang toàn bài, thang phần V1, điểm tối đa theo nhánh và kết quả chấm thử. Dùng cùng cấu hình trong xem trước, sinh đề và chấm thật. Khi lưu lỗi, giữ bản đang nhập; khi xuất bản lỗi, phiên bản trước tiếp tục có hiệu lực.

Trước khi bỏ trường điểm cũ, chuyển các giá trị và quy tắc thực tế đã dùng của từng phiên bản đề sang biểu điểm riêng của phiên bản đó. Đối chiếu cả điểm tối đa và kết quả chấm thử. Với nhóm ngẫu nhiên từng phụ thuộc điểm của từng câu, bảo toàn các mức khác nhau trong cấu hình của phiên bản đề cũ. Đề thiếu dữ liệu để tái tạo chính xác được đánh dấu “Cần xác nhận biểu điểm” trước khi mở lượt mới.

Lượt đang làm tiếp tục dùng bản chụp đã gắn với lượt. Nếu lượt cũ còn phụ thuộc dữ liệu điểm trong ngân hàng, phải cố định quy tắc và điểm hiệu lực vào lượt trước khi ngừng dùng trường cũ. Kết quả đã nộp giữ nguyên. Chỉ loại bỏ trường lưu điểm cũ sau khi đối chiếu và xử lý xong các tham chiếu đang sử dụng.

Với lượt mới, cố định phiên bản cấu trúc, biểu điểm, quy tắc quy đổi và band khi bắt đầu; ghi lại ánh xạ vị trí với câu/ý đã giao. Với nhánh chọn giữa lượt, áp dụng cùng phiên bản và lưu nhánh khi sinh phần đó. Chấm lại cùng dữ liệu của lượt phải ra cùng kết quả.

Nếu chấm lỗi, hiện trạng thái đang xử lý/lỗi, cho xử lý lại theo phiên bản của lượt. Kết quả học viên có điểm phần, tổng, mẫu số, nhãn điểm luyện/điểm thô và số câu đúng một phần khi áp dụng.

Thiết lập điểm theo cấu trúc bài thi     •     9

THIẾT LẬP BÀI THI     /     YÊU CẦU PHÁT TRIỂN

Tình huống

Kết quả cần quan sát

01. Tạo đề từ mẫu

Chọn Toán SP2E 2025 và 2026 lần lượt sinh hai biểu điểm đúng phạm vi. Năm của mẫu được nhận diện theo phiên bản đã chọn.

02. Đúng 3/4 ý

THPTQG được 0,5; V-SAT được 3 điểm thô; TSA được 0; Vật lí SP2E 2025 được 0,6. Phần xem trước và kết quả thật trùng nhau.

03. Nhiều đáp án và làm tròn

H-SCA luyện, 2 câu loại chọn một phương án đúng ở nhóm nhiều đáp án, mỗi câu 0,125. Lưu điểm thành phần 0,125 + 0,125 = 0,25 trước bước làm tròn cuối.

04. Chùm và câu cha

HSA: chùm 3 câu con có 2 câu đúng được 2 điểm. V-SAT: 1 câu ghép đúng 3/4 mục được 4,5 điểm; khác với câu Đ/S đúng 3/4 ý được 3 điểm.

05. Mã và nhánh

HSA chỉ chấm 3 môn đã chọn hoặc Tiếng Anh. QDA chỉ chấm mã đã chọn. Hai câu Đ/S Tin THPT ngoài nhánh không được tính là bỏ trống.

06. Thiếu biểu điểm

V-ACT đủ 120 câu, thiếu mô hình IRT: cho xem số đúng, chặn kết quả mang nhãn IRT. BCA thiếu quy tắc sai/bỏ trống: đánh dấu đúng dòng cần xác nhận.

> Ghi chú triển khai (2026-12-07, UNI-3061): trong lúc chờ BA xác nhận (câu hỏi 1), mặc định BCA tạm đặt câu sai và câu bỏ trống 0 điểm, dòng mang nhãn quy ước luyện tập. BA chốt 08/12 (UNI-3077): sai và bỏ trống 0 điểm là quy tắc chính thức, dòng mang nguồn "theo tài liệu".

07. Chỉ làm phần tự động

SP2E Văn 2025: đúng 25/30 câu đọc hiểu được 5/6. V-SAT Văn tối đa 120. THPTQG Văn không phát sinh điểm máy chấm giả.

08. Thay đổi cấu trúc

Đổi số ý hoặc số câu của một nhóm thông báo chênh lệch đúng nhóm; giữ dòng tùy chỉnh của môn khác. Khôi phục mặc định cần xác nhận.

09. Câu ngẫu nhiên

Hai lần sinh câu khác nhau vào cùng nhóm chuẩn nhận cùng quy tắc và cùng điểm tối đa. Đảo câu hoặc phương án vẫn đối chiếu đúng đáp án.

10. Tương thích và lịch sử

Đề cũ đã chuyển đổi cho cùng điểm khi dùng cùng bộ đáp án. Lượt đang làm và kết quả đã nộp giữ nguyên sau khi loại bỏ trường điểm cũ.

11. Bài luyện tự tạo

Có thể khai báo cách chấm theo nhóm và kiểm tra trước khi bán. Thiếu quy tắc ở nhóm bắt buộc thì lưu được nháp, chưa công bố được chế độ điểm tương ứng.

12. Ngân hàng không có trường điểm

Tạo và sao chép được câu chùm chỉ với nội dung, câu con và đáp án. API đọc và tệp xuất không trả điểm; nhập tệp cũ báo đã bỏ qua cột điểm. Câu được chấm theo biểu điểm bài khi sử dụng.

Các mục 4–8 đối chiếu năm ảnh biểu điểm, ảnh danh mục, ảnh màn hình và năm tệp Word đính kèm. Khi triển khai, xác nhận những dòng còn thiếu (như BCA và chọn nhiều đáp án), các thang luyện và chính sách làm tròn tại mốc giữa nếu nguồn chưa quy định. Phạm vi đề xuất bao phủ 10 mục nhìn thấy trong danh sách.

Thiết lập điểm theo cấu trúc bài thi     •     10

— Opened Thiết lập điểm theo từng cấu trúc bài thi.docx

