# Code

[← Mục lục](README.md)

Tab **1 · Code** là nơi viết chương trình cho robot, bằng ngôn ngữ kiểu Arduino (C), có `setup()` và `loop()` như Arduino Uno thật.

![Tab Code: khung code bên trái, bảng chân nối bên phải](anh/code-tab.png)

## 1. Chọn code mẫu

1. Bấm **Code mẫu**.
2. Chọn một bài:
   - **Dò line cơ bản (P)**: ngắn, dễ đọc, lái theo độ lệch của vạch. Hợp để bắt đầu.
   - **Dò line nâng cao (PD, góc gấp, khe)**: chạy êm hơn, qua được góc gấp, khe, nét đứt; có siêu âm phía trước thì dừng trước vật cản.
   - **Đo siêu âm (mọi cảm biến đang gắn)**: đọc lần lượt từng siêu âm đang gắn trên robot, in khoảng cách ra Serial.
3. Nếu trong khung đang có code bạn tự viết, trang hỏi trước:
   **Thay bằng code mẫu** (code cũ mất) hoặc **Giữ code đang viết**.

![Menu Code mẫu](anh/code-mau-menu.png)

![Trang hỏi trước khi thay code đang viết](anh/code-hoi-truoc-khi-thay.png)

## 2. Sửa code

- Gõ thẳng vào khung. Code **tự lưu** sau khi gõ.
- Đầu mỗi code mẫu có các số để chỉnh, ví dụ trong bài cơ bản:
  - `#define BASE 110`: tốc độ nền (0 đến 255);
  - `#define KP 28`: lái gắt tới đâu khi lệch vạch;
  - `#define LINE HIGH`: mức mắt báo khi thấy vạch đen. Sân **nền đen, vạch trắng** thì đổi thành `LOW`.
- Bài nâng cao có thêm `MAX_SPEED`, `MIN_SPEED`, `KP`, `KD`, `STOP_CM` (dừng khi vật cản gần hơn số cm này).

## 3. Kiểm tra code

1. Bấm **Kiểm tra code**.
2. Không lỗi: dòng dưới khung báo "Code không lỗi. Sang tab Sân để chạy."
3. Có lỗi: dòng dưới khung báo màu đỏ **Dòng … : …**, và dòng đó được tô xanh trong khung.

![Báo lỗi: Dòng 16: Thiếu ";", gặp "void"](anh/code-bao-loi.png)

Mẹo: lỗi "thiếu `;`" thường nằm ở **dòng ngay trên** dòng được báo. Trong ảnh, dòng 14 thiếu dấu `;` nên trang báo ở dòng 16.

Nếu bấm Chạy ở tab Sân mà code lỗi, ô Kết quả cũng báo "Lỗi dịch ở dòng … (sửa ở tab Code)".

## 4. Robot nối vào chân nào

Bảng **Robot nối vào chân nào** bên phải cho biết mỗi linh kiện nối vào chân nào của bo:

- mắt dò line đánh số **từ trái sang phải** (OUT0 là mắt bên trái);
- siêu âm có TRIG và ECHO;
- mạch motor có ENA, IN1, IN2 (bánh trái) và ENB, IN3, IN4 (bánh phải).

Đổi dây ở tab **Xưởng · Điện** thì bảng này đổi theo, và **code phải sửa cho khớp chân** (code mẫu ghi số chân ở đầu bài).

## 5. Serial

Trong `setup()` viết `Serial.begin(9600);`, rồi dùng `Serial.print(...)` hoặc `Serial.println(...)` ở đâu cũng được. Chữ in ra hiện ở ô
**Serial Monitor** cuối cột bên phải tab Sân, khi robot chạy.

![Serial Monitor ở tab Sân](anh/serial.png)

## 6. Viết được gì, chưa được gì

Mở **Hỗ trợ một phần Arduino C: xem danh sách** ở bảng bên phải.

- **Có**: biến, mảng, hàm, `if` / `while` / `for` / `switch`, `pinMode`, `digitalRead` / `digitalWrite`, `analogRead` / `analogWrite`,
  `millis`, `delay`, `pulseIn`, `Serial`.
- **Chưa có**: con trỏ, `String`, thư viện ngoài (`#include`).
- **Chưa có nút lưu code thành tệp**. Muốn giữ code: bấm vào khung, Ctrl+A, Ctrl+C, dán vào một tệp chữ (`.ino` hay `.txt`). Muốn
  dùng lại: dán vào khung.

## Đọc tiếp

[Mô phỏng và kết quả](muc-mo-phong.md) · [Xưởng · Điện](xuong-dien.md)
