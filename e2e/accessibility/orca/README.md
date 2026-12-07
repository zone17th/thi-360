# Kiểm lời đọc của menu học viên

Ca local này chạy Orca, Chromium và eSpeak NG trong một màn hình ảo riêng của Docker. Nó dùng bàn phím trên màn hình ảo và đọc các chuỗi thực sự tới bộ tổng hợp tiếng nói. Selenium kiểm phần tử đang focus độc lập. Không bật trình đọc màn hình, dùng bàn phím hay đọc clipboard của máy chủ.

Trên máy phát triển chạy Docker Desktop, khởi động web học viên ở `localhost:3000` và backend, Keycloak, PostgreSQL, Redis, MinIO của **môi trường E2E riêng** như trong cấu hình Playwright. Fixture `student01` cần đăng nhập được. Container chuyển tiếp cổng 3000 của loopback tới máy chủ Docker; không dùng với môi trường thật. Tại thư mục này:

```sh
docker build -t thi360-local/uni3017-shell-check:1 .
docker run --rm --init --shm-size=512m --security-opt=no-new-privileges thi360-local/uni3017-shell-check:1
```

Trước khi vào ứng dụng, Tab/Tab/Shift+Tab phải cho đúng tên hai nút ngẫu nhiên và trả về đúng nút đầu tiên. Trên trang đơn hàng tiếng Anh, ca thử kiểm thứ tự giữa ngôn ngữ và tài khoản, lời đọc mục Support, trạng thái đóng và focus trên chính nút mở sau Escape. Kết quả JSON ghi rõ lời đọc, phím và phiên bản. Đây là bằng chứng Orca trên Linux, không phải một lượt Windows Narrator. Tệp chẩn đoán của trình đọc chỉ ở trong container và được bỏ cùng container.
