/**
 * Vùng bấm tối thiểu 44px trên màn cảm ứng cho liên kết và nút dạng chữ (cao 20px): phần tử giả mở rộng vùng nhận
 * chạm lên trên, xuống dưới 12px và sang hai bên 8px, kích thước nhìn thấy không đổi. Chuột và bút giữ nguyên.
 */
export const coarseTextHitArea =
  "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-3";

/**
 * Cỡ chữ ô nhập của web học viên: 16px ở màn hẹp và trên màn cảm ứng (kit mặc định 14px). iOS phóng to cả trang khi
 * focus vào ô có chữ dưới 16px. Đặt qua `className` của `Input`/`PasswordField`; không đổi `fieldBase` của kit.
 */
export const touchFieldText = "max-sm:text-title pointer-coarse:text-title";

/**
 * Khung bề rộng nội dung dùng chung cho mọi trang web học viên (thanh đầu trang, nội dung chính, chân trang):
 * tối đa 1440px, căn giữa, đệm ngang 16px (1rem) dưới 640px và 24px (1.5rem) từ 640px (DESIGN.md mục 4).
 * Đồng bộ với biến CSS `--student-container-*` trong `app/globals.css`.
 */
export const studentContainer = "mx-auto w-full max-w-[1440px] px-4 sm:px-6";
