# Xưởng · Cơ khí

[← Mục lục](README.md)

Tab **3 · Xưởng**, nút **Cơ khí**: chỉnh hình dáng và linh kiện của robot. Bên trái là hình robot nhìn từ trên xuống, có kích thước;
bên phải là các thanh chỉnh.

![Xưởng Cơ khí](anh/co-khi.png)

## 1. Bắt đầu từ một xe mẫu

1. Bấm **Bắt đầu từ mẫu**.
2. Chọn **Xe 2 mắt**, **Xe 3 mắt** hoặc **Xe 5 mắt**.
3. Trang hỏi trước, vì robot đang chỉnh sẽ bị thay và **không hoàn tác được**: bấm **Thay bằng xe mẫu** hoặc **Giữ robot đang chỉnh**.

![Menu Bắt đầu từ mẫu](anh/co-khi-bat-dau-tu-mau.png)

## 2. Đọc hình robot

- **Chấm cam** là **tâm trục bánh**: xe quay tại chỗ quanh điểm này. Mọi vị trí tính bằng mm từ đây.
- Chấm đỏ là các mắt dò line, kèm tên chân (A0, A1…).
- Vòng tròn nhỏ là **bánh tự lựa**. Thanh tím là siêu âm, có hình quạt là vùng đo.

## 3. Chỉnh kích thước

Mỗi ô có **thanh kéo** và **ô gõ số**. Kéo thanh thì hình và bảng số đổi ngay.

- **Thân xe**: Dài, Rộng, Trục bánh cách đuôi xe, Bánh tự lựa cách đuôi xe.
- **Bánh xe**: Khoảng cách hai bánh, Đường kính bánh, **Động cơ**, **Pin**.
- **Thanh cảm biến dò line**: Số mắt (1 đến 8), Khoảng cách mắt, Cách trục bánh về phía trước, Lệch sang trái, Độ cao lắp so với sàn,
  **Loại mắt** (TCRT5000 ra số, hoặc kiểu QTR-A ra analog).

## 4. Bảng số tự tính

Dưới hình là bảng số tính từ kích thước và linh kiện:

- **Tốc độ tối đa** (cm/s);
- **Quay tại chỗ** (°/s);
- bán kính quay khi **một bánh đứng yên**;
- đường cong khi **hai bánh lệch nhau 10 %** tốc độ;
- **phần trọng lượng đè lên bánh chủ động** (càng nhiều càng bám);
- **mắt dò line ở trước trục** bao xa (xa thì thấy cua sớm nhưng lắc mạnh hơn).

Thử: kéo **Khoảng cách hai bánh** từ nhỏ sang lớn và xem "Quay tại chỗ" đổi thế nào.

## 5. Gắn thêm siêu âm, mạch đo pin

1. Ở mục **Gắn thêm**, tích **Siêu âm trước**, **Siêu âm bên trái**, **Siêu âm bên phải** (chọn bất kỳ, tối đa ba cái).
2. Mục **Siêu âm: vị trí và hướng** hiện ra: chỉnh chỗ gắn và **Hướng nhìn** (0 = thẳng trước, dương = quay sang trái) cho từng cái.
3. **Mạch đo pin**: để code đọc điện áp pin qua chân analog.
4. **Camera**: mới là bản thử, chưa dùng được với Uno.

![Ba siêu âm: trước, trái, phải, với vị trí và hướng nhìn](anh/co-khi-ba-sieu-am.png)

Nhiều siêu âm bắn cùng lúc sẽ **nghe nhầm** tiếng vọng của nhau (từ mức mô phỏng 1), như ngoài đời. Trong code, đo lần lượt, mỗi lần
cách nhau 60 ms (xem code mẫu **Đo siêu âm**).

**Siêu âm bị chính xe chắn.** Nhìn từ trên, nếu trong hình quạt đo (15°) của một siêu âm, từ mắt siêu âm tới mép xe, có thanh dò line,
bánh xe, camera hay siêu âm khác, thì phần quạt đó tô **đỏ nhạt** và dưới hình hiện dòng "Siêu âm … có thể bị … chắn sóng". Ngoài đời
còn tuỳ độ cao lắp: siêu âm lắp cao hơn bộ phận kia thì sóng đi phía trên. Cách sửa: đặt siêu âm sát mép xe (ví dụ mép trước), hoặc lắp
cao hơn. Đây chỉ là cảnh báo, xe vẫn chạy được; mô phỏng hiện chưa cho bộ phận của xe chắn sóng thật.


Gắn thêm linh kiện thì dây được **tự nối** vào chân còn trống. Xem và sửa ở [Xưởng · Điện](xuong-dien.md).

## 6. Kiểm tra và lưu robot

- Cuối trang có dòng kiểm tra: "Robot hợp lệ…", hoặc **Lưu ý** / **Lỗi** (ví dụ bánh tự lựa đặt sai làm xe thật bị lật).
- **Nâng cao: tệp robot (JSON)** → **Lưu (.json)** để tải robot về (`robot.json`), **Mở…** để mở lại.

## Đọc tiếp

[Xưởng · Điện](xuong-dien.md) · [Cho giáo viên](cho-giao-vien.md)
