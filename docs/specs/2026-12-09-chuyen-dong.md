# Đặc tả: chuyển động và hành vi chuyển trạng thái (UNI-3089)

> 09/12/2026 · Áp dụng cho web học viên, web quản trị, app Android, app iOS. Bản tóm tắt luật nằm ở `DESIGN.md` mục 7; tệp này giữ lý do, bảng số đầy đủ và cách kiểm.

## 1. Vì sao

Người dùng (M.Trường) muốn mọi chỗ đổi trạng thái trong sản phẩm chạy mượt như ứng dụng của Apple. Tham khảo: bài "怎么让 Gemini 4 Neon 做出苹果风的 UI 动效" (@VaneAILab, 08/12/2026). Ý chính của bài:

1. Cái khó không phải chất liệu (kính, bóng) mà là **cách đi từ trạng thái này sang trạng thái kia**: ô tìm kiếm khi focus mở ra gợi ý, menu con bật ra theo cấp, thông báo từ dạng chồng mở thành danh sách. Mỗi biến hình có lò xo giảm chấn; không chỗ nào cắt cứng.
2. Đừng tả bằng tính từ ("cao cấp", "mượt"). **Viết cảm giác thành số**: thời lượng, độ cứng và độ tắt của lò xo. Có số thì lần nào cũng làm đúng.
3. **Mỗi thành phần chỉ một động từ.** Nút: nhấn xuống. Tab: trượt sang. Công tắc: lật qua. Ít động tác thì mắt mới theo kịp.
4. **Nói rõ cái KHÔNG làm** quan trọng hơn nói cái cần thêm. Phong cách Apple là bỏ đến khi không bỏ được nữa.
5. **Tự chụp vài khung hình kiểm trước** khi báo xong; phản hồi ngắn, cụ thể.

Thi 360 giữ bộ nhận diện hiện có (màu, chữ, bo góc trong `DESIGN.md`). Đợt này **không** thêm kính mờ, không đổi màu, không đổi bố cục. Chỉ đổi cách các trạng thái chuyển sang nhau.

## 2. Bảng số

### 2.1 Ba lò xo (dùng chung cả 4 bề mặt)

`response` = chu kỳ dao động riêng (giây), `ζ` = tỉ số tắt dần. Độ cứng (stiffness) cho khối lượng 1 = ω² = (2π/response)².

| Tên | response | ζ | ω | stiffness | Vượt | Thời gian ổn định (±0,5%) | Dùng cho |
|---|---|---|---|---|---|---|---|
| `snappy` | 0,30 s | 0,82 | 20,94 | 439 | 1,1% | 350 ms | Vật nhỏ đổi vị trí: vạch tab, núm công tắc, ô chọn trong nhóm phân đoạn, menu và popover mở ra |
| `smooth` | 0,42 s | 1,0 | 14,96 | 224 | 0 | 500 ms | Vật lớn hoặc đổi kích thước: dialog, drawer, sheet, khối mở rộng/thu gọn, danh sách thông báo mở ra |
| `bouncy` | 0,35 s | 0,62 | 17,95 | 322 | 8,4% | 500 ms | **Chỉ** lúc thả nút sau khi nhấn và dấu hiệu thành công (dấu tích lưu xong). Không dùng cho vật lớn |

Cách viết trên từng nền tảng:

- **Web:** biến CSS `--ease-spring-snappy|smooth|bouncy` (hàm `linear()` lấy mẫu 21 điểm từ phương trình lò xo) đi cùng `--duration-spring-snappy` 350ms, `--duration-spring-smooth` 500ms, `--duration-spring-bouncy` 500ms. Khai báo ở `packages/ui/src/styles/tokens.css`. Không thêm thư viện chuyển động.
- **iOS (SwiftUI):** `.spring(response: 0.30, dampingFraction: 0.82)`, `.spring(response: 0.42, dampingFraction: 1.0)`, `.spring(response: 0.35, dampingFraction: 0.62)`. Đặt ở một chỗ (`Core/Theme`, ví dụ `Motion.snappy`), không rải số.
- **Android (Compose):** `spring(dampingRatio = 0.82f, stiffness = 439f)`, `spring(1.0f, 224f)`, `spring(0.62f, 322f)`. Đặt ở một chỗ (`core/theme`, ví dụ `Thi360Motion`).

### 2.2 Thời lượng tuyến tính (khi không dùng lò xo)

| Token web | Giá trị | Dùng cho |
|---|---|---|
| `--duration-instant` | 100 ms | Phản hồi nhấn (scale xuống) |
| `--duration-fast` | 150 ms | Đổi màu, viền, bóng, độ mờ; hiện/ẩn tooltip; thoát của vật nhỏ |
| `--duration-base` | 200 ms | Vào của vật nhỏ không dùng lò xo; đổi trang con (`route-in`); thoát của dialog/drawer |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Mọi chuyển động vào không dùng lò xo |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Chuyển động thoát |

Luật thoát: **thoát nhanh hơn vào** (khoảng 60–70%), dùng `ease-in`, không nảy.

## 3. Mỗi thành phần một động từ

| Thành phần | Động từ | Cụ thể |
|---|---|---|
| Nút (Button) | nhấn xuống | `:active` scale 0,97 trong 100 ms; thả ra về 1 theo `bouncy`. Nút bị vô hiệu hoặc đang xử lý không co. |
| Nút icon (IconButton) | nhấn xuống | scale 0,92, cùng nhịp với nút |
| Tab, NavTabs, nhóm phân đoạn | trượt sang | Một vạch/nền chỉ mục đang chọn trượt từ mục cũ sang mục mới theo `snappy`; chữ đổi màu 150 ms. Không làm vạch mờ đi rồi hiện lại ở chỗ mới. |
| Công tắc (Switch) | lật qua | Núm trượt theo `snappy`; nền đổi màu 150 ms. Lúc đang nhấn núm giãn ngang 4px. |
| Checkbox, radio | đánh dấu | Dấu tích vẽ nét (stroke) 150 ms `ease-out`; chấm radio nở từ 0,5 lên 1 theo `snappy` |
| Ô nhập, ô tìm kiếm | mở ra | Focus: viền và vòng focus 150 ms. Có chữ: nút xóa "bật ra" (scale 0,6→1 + hiện dần, `snappy`); xóa hết thì thu lại. Ô tìm kiếm có gợi ý: bảng gợi ý mở ra từ ngay dưới ô (popover). |
| Menu, Dropdown, Select, Combobox, Popover | mở ra từ chỗ bấm | Gốc biến hình = vị trí nút bấm (`transform-origin` lấy từ biến của Radix). scale 0,96→1 + hiện dần theo `snappy`; thoát 150 ms. Menu con trượt 4px từ phía menu cha. |
| Tooltip | hiện ra | Hiện dần + dịch 2px từ phía nút, 150 ms; không lò xo |
| Dialog | nổi lên | scale 0,96→1 + hiện dần theo `smooth`; nền tối hiện dần 200 ms. Thoát: 0,98 + mờ, 150 ms |
| Drawer, bottom sheet | trượt vào | Từ đúng cạnh của nó theo `smooth`; thoát 200 ms `ease-in` |
| Khối mở rộng (accordion, dòng chi tiết, "Xem thêm", bộ lọc nâng cao) | mở ra | Chiều cao animate (dùng `grid-template-rows: 0fr→1fr` hoặc `interpolate-size`), nội dung hiện dần, chevron xoay 180° cùng nhịp, theo `smooth` |
| Toast / thông báo | xếp chồng → mở ra | Toast mới trượt vào từ mép theo `snappy`. Nhiều toast: xếp chồng (mỗi cái sau thụt 8px, scale 0,95); rê chuột/chạm vào chồng thì mở thành danh sách theo `smooth`. Đóng: trượt ra + mờ 150 ms; các cái còn lại dồn chỗ theo `smooth` |
| Danh sách: thêm/xóa/sắp xếp | dồn chỗ | Mục mới hiện dần + cao dần; mục bị xóa mờ đi rồi khép lại; các mục khác dịch về chỗ mới theo `smooth` (FLIP / View Transitions / `animateItem`) |
| Khung xương (skeleton) → dữ liệu | thay thế | Nội dung hiện dần 150 ms đúng chỗ khung xương, không xô bố cục |
| Thẻ (chỉ web học viên) | nhấc lên | Rê chuột: dịch lên 2px + bóng `md`, 150 ms. Admin giữ luật cũ: thẻ không có hiệu ứng rê chuột |
| Đổi trang con trong nhóm tab | trượt lên | Giữ `route-in` (hiện dần + 4px, 200 ms) |
| Thanh tiến độ | chạy tới | Độ rộng đổi theo `smooth` |
| Số điểm ở màn kết quả | đếm lên | Một lần duy nhất khi màn mở, tối đa 600 ms, `ease-out` |

Thành phần nào không có trong bảng: chọn **một** động từ gần nhất ở trên, ghi vào báo cáo lane để bổ sung bảng.

## 4. Không làm

- Không kính mờ, không phát sáng/neon, không gradient động, không thị sai (parallax), không pháo giấy, không hiệu ứng chạy lặp vô hạn (trừ spinner và ánh khung xương đã có).
- Không thêm động tác thứ hai cho một thành phần (nút vừa co vừa đổi bóng vừa xoay icon là sai).
- Không animate thuộc tính gây tính lại bố cục trên vùng lớn (`width`, `top`, `left`, `margin` của bảng, trang). Chỉ `transform`, `opacity`; riêng chiều cao khối mở rộng dùng mẹo grid ở trên.
- Không làm chậm người dùng: mọi chuyển động **ngắt được** (bấm lại giữa chừng thì đi tiếp từ vị trí hiện tại, không chờ xong). Không chặn bấm trong lúc chạy hiệu ứng.
- Không trễ dây chuyền (stagger) quá 30 ms mỗi mục và quá 150 ms tổng; danh sách dài thì chỉ vài mục đầu có trễ.
- Không có hiệu ứng khi tải trang lần đầu của khung ứng dụng (thanh bên, thanh trên). Chỉ có khi người dùng gây ra việc đổi trạng thái.
- **Màn làm bài thi giữ yên.** Chọn đáp án: trạng thái đã chọn hiện ngay (đổi màu 100 ms), không nảy, không rung. Đồng hồ đếm ngược không có hiệu ứng số. Chuyển câu: hiện dần 150 ms, không trượt ngang. Không gì được làm thí sinh mất tập trung.
- Không dùng chuyển động để báo trạng thái mà không có chữ/icon đi kèm (rung ô lỗi chỉ là phụ, lỗi vẫn phải có chữ).
- Không viết số thời lượng/đường cong trực tiếp trong component: dùng token/hằng chung của mục 2.

## 5. Giảm chuyển động

- Web: `prefers-reduced-motion: reduce`. iOS: `@Environment(\.accessibilityReduceMotion)`. Android: thang `ANIMATOR_DURATION_SCALE` = 0 và cài đặt "Xóa hiệu ứng" (đọc qua `Settings.Global`).
- Khi giảm chuyển động: bỏ mọi dịch chuyển, co giãn và nảy; giữ đổi màu và hiện dần ≤ 150 ms (hoặc đổi ngay). Spinner giữ luật cũ (quay chậm 6 giây một vòng).
- Web: giữ quy ước hiện có ở `DESIGN.md` mục 7 (`motion-safe:data-[state=open]:animate-*` cho phần tử theo trạng thái, `motion-reduce:transition-none` cho chỗ khác).

## 6. Cách kiểm của mỗi lane

1. **Kiểm kê trước khi sửa:** liệt kê mọi chỗ đổi trạng thái trên bề mặt mình (màn, thành phần), ghi hành vi hiện tại (cắt cứng / có hiệu ứng / sai số) và động từ sẽ dùng theo mục 3. Đưa bảng này vào báo cáo.
2. **Làm.** Dùng token/hằng chung, tái dùng thành phần có sẵn, không để mã chết.
3. **Chụp khung hình:** với mỗi chuyển động đã đổi, chụp 3 khung (đầu, giữa, cuối) hoặc quay ngắn rồi tự xem; sửa chỗ nhòe, giật, nháy, lệch bố cục trước khi báo. Web: Playwright với `page.clock` hoặc tạm dừng animation qua `document.getAnimations()`; kiểm cả sáng và tối, cả tiếng Việt và tiếng Anh.
4. **Test:** chỉ chạy test vùng bị ảnh hưởng. Test thành phần kiểm: có lớp/hằng chuyển động đúng, có nhánh giảm chuyển động, không chặn bấm.
5. Báo cáo cuối: bảng kiểm kê, danh sách file đổi, lệnh test đã chạy và kết quả, đường dẫn ảnh khung hình.
