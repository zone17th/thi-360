# UNI-3031 · Kiểm Android tại máy

Thiết bị thử là AVD API 34. Mỗi lượt có DB và bucket riêng. [Biên nhận theo lượt, SHA của APK, log và ảnh](android-device-checks.json).

| Hành vi | Quan sát |
|---|---|
| Web tạo phiếu, Android đọc | [ID và bằng chứng của hai phiên](web-android-on-develop.json). A đọc đúng phiếu, tin và hai tệp; B không thấy phiếu và không đọc được nội dung. |
| Android tự gửi và khôi phục | Một phiếu, một tin, hai tệp đúng mã băm. Ngắt trước gửi hoặc sau commit rồi khôi phục: mỗi khóa chỉ tạo một phiếu. |
| Chọn rồi bỏ tệp | Bộ chọn hệ thống trả một PNG; máy chủ nhận một PUT và một DELETE thành công cho cùng tệp, sau đó tin được gửi không kèm tệp. |
| Bàn phím và màn hình | [16 cặp ảnh PNG kèm mã băm](android-form-images.zip): bốn kích thước × Việt/Anh × sáng/tối, cỡ chữ 140%. Hai ảnh mỗi ô ghi trường nhập khi mở bàn phím và nút Gửi. Bộ hồi quy bàn phím đạt 96/96 ca. Kênh đóng: hai hành trình điều hướng và bốn ảnh Roborazzi đạt. |
| TalkBack | Bộ tổng hợp thử nhận cả thông báo khi tải lỗi và khi tin mới đã được ghi. Lượt này kiểm nội dung TalkBack chuyển đến bộ tổng hợp, không đo phát âm. |

Các lượt trên không dùng chung một phiên máy chủ. Chưa dùng chúng để xác nhận luồng web → Android → iOS trên cùng biên nhận.
