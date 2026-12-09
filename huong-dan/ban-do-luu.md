# Bản đồ: lưu sân

[← Mục lục](README.md)

Có hai kiểu lưu:

- **Tự lưu trong trình duyệt**: luôn bật, không cần làm gì. Chỉ có trên máy đó, trình duyệt đó.
- **Lưu sân vào máy**: tải sân về thành một **tệp `.json`**. Dùng để giữ lâu, nộp bài, hoặc gửi cho người khác (giáo viên gửi cả lớp).

## Lưu sân thành tệp

1. Ở tab **2 · Sân**, bấm nút **Sân** (góc phải hàng nút).
2. Chọn **Lưu sân vào máy**.

   ![Menu Sân, mục Lưu sân vào máy](anh/luu-san-menu.png)

3. Trình duyệt tải về một tệp đặt tên theo tên sân và ngày, ví dụ **`san-mau-chu-u-net-dut-khe-cua-phai_2026-12-09.json`**, thường
   nằm trong thư mục **Tải xuống** (Downloads). Không có hộp thoại hỏi tên; dưới sân hiện dòng nhắc tên tệp vừa lưu.
4. Nên **đổi tên** tệp cho dễ nhận, ví dụ `san-lop-10A-bai-1.json`. Giữ nguyên đuôi **`.json`**.

Tệp sân chứa: mọi vạch, kiểu vạch, màu nền, xe xuất phát, đích, vật cản, đèn, ánh sáng phòng, mặt sàn.
Tệp **không** chứa: code, robot, mức mô phỏng, seed, giới hạn thời gian, cỡ ô bắt điểm.

## Lưu cả code và robot

- **Robot**: tab **3 · Xưởng** → mở **Nâng cao: tệp robot (JSON)** ở cuối trang → **Lưu (.json)**. Trình duyệt tải về `robot.json`.
- **Code**: chưa có nút lưu code thành tệp. Cách làm: bấm vào khung code, **Ctrl+A** (chọn hết), **Ctrl+C** (chép), rồi dán vào một tệp
  chữ, ví dụ `bai-1.ino` hoặc `bai-1.txt`.

## Tự lưu trong trình duyệt

Sân, robot, code và cài đặt chạy được **tự lưu** sau mỗi thay đổi. Đóng trang, mở lại vẫn còn. Nhưng:

- mở bằng máy khác hoặc trình duyệt khác thì **không** thấy;
- cửa sổ ẩn danh (Incognito / InPrivate) thường **xoá hết** khi đóng;
- xoá dữ liệu duyệt web cũng xoá sân.

Muốn chắc chắn không mất bài thì **Lưu sân vào máy**.

## Đọc tiếp

[Mở lại sân đã lưu, sân bản cũ](ban-do-dung-ban-do-cu.md) · [Tải lên sân người khác gửi](ban-do-tai-len.md)
