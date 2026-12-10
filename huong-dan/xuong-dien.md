# Xưởng · Điện

[← Mục lục](README.md)

Tab **1 · Xưởng**, nút **Điện**: nối dây từ linh kiện tới bo Arduino Uno. Bên trái là sơ đồ (linh kiện bên trái, bo bên phải), bên phải
là **Bảng dây**.

![Xưởng Điện: sơ đồ nối dây và Bảng dây](anh/dien.png)

## 1. Đọc sơ đồ

- Mỗi linh kiện một khung, mỗi **cổng** là một chấm tròn bên phải khung. Chữ xanh cạnh chấm là chân đang nối (ví dụ **A0**, **D2**).
- Mỗi linh kiện một màu dây, nên nhìn màu là biết dây của linh kiện nào.
- Chân có dấu `~` trên bo là chân có **PWM**. Cổng ghi "cần PWM" (tốc độ motor) chỉ nối được vào chân có `~`.
- Nguồn (5V, GND, VIN) được nối sẵn, chưa cần vẽ.
- Rê chuột lên một linh kiện hay một chân: dây của nó nổi lên, dây khác mờ đi.

## 2. Nối một dây trên sơ đồ

1. Bấm vào **chấm cổng** của linh kiện (ví dụ TRIG của siêu âm). Dòng dưới sơ đồ ghi "Đang chọn …".
2. Các chân dùng được trên bo có **viền xanh lá**.
3. Bấm một chân có viền xanh lá. Dây được nối.
4. Bấm lại cổng đang chọn để huỷ.

Cũng có thể **kéo** từ cổng sang chân.

Nếu chân đó đang nối linh kiện khác, dây cũ được gỡ ra và trang báo linh kiện kia giờ chưa nối.

![Đang chọn cổng TRIG: chân dùng được có viền xanh lá](anh/dien-chon-cong.png)

## 3. Nối dây bằng Bảng dây

Tiện trên điện thoại hoặc khi sơ đồ nhỏ.

1. Ở **Bảng dây**, tìm dòng của cổng cần nối.
2. Chọn chân trong ô **Chân bo**. Danh sách chỉ có chân hợp với cổng đó; chân đang bận ghi "(đang nối …)".
3. Nút hình phích cắm cuối dòng: gỡ dây của cổng đó.

Hai nút dưới bảng:

- **Tự nối các cổng còn trống**;
- **Gỡ hết dây**.

![Bảng dây](anh/dien-bang-day.png)

## 4. Kiểm tra

Cuối trang có danh sách kiểm tra:

- "**Robot hợp lệ: mọi cổng đã nối, không trùng chân.**" là được;
- **Lưu ý**: ví dụ một cổng chưa nối dây, hay cổng cần PWM nối vào chân không có PWM (motor chỉ chạy hết tốc hoặc dừng);
- **Lỗi**: ví dụ một chân nối hai dây, hay hết chân trên bo.

![Kiểm tra: một cổng chưa nối dây](anh/dien-kiem-tra.png)

## 5. Nhớ sửa code

Đổi dây thì số chân trong code cũng phải đổi theo. Bảng **Robot nối vào chân nào** ở tab Code ghi chân mới. Xem [Code](code.md#4-robot-nối-vào-chân-nào).

## 6. Lắp robot thật theo Bảng dây

**Bảng dây** chính là danh sách nối dây để lắp robot thật: mỗi dòng là một sợi dây từ cổng linh kiện tới chân bo Uno. Chụp màn hình hoặc
chép bảng ra giấy, nối đúng như bảng, thì code chạy trong mô phỏng dùng được số chân y hệt trên robot thật.

Robot thật vẫn cần chỉnh lại các số trong code (tốc độ, hệ số lái), vì linh kiện thật mỗi cái một khác.

## Đọc tiếp

[Xưởng · Cơ khí](xuong-co-khi.md) · [Code](code.md)
