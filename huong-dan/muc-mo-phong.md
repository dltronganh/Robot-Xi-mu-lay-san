# Mô phỏng và kết quả

[← Mục lục](README.md)

Cột bên phải tab **3 · Sân**: chạy robot, chọn mức "đời thật", đọc kết quả và cảm biến.

## 1. Chạy

- **Chạy** / **Tạm dừng** / **Chạy tiếp**: một nút, bấm lại để đổi.
- **Dừng**: dừng hẳn, đưa xe về chỗ xuất phát (vẫn giữ kết quả lần vừa chạy).
- **+10 ms**: chạy thêm 10 mili giây rồi dừng, để xem từng bước.
- **Tốc độ**: **×1** (bằng thời gian thật), **×4**, **nhanh nhất**.

Phím tắt (khi con trỏ không nằm trong ô nhập hay trên một nút):

- **Space** (phím cách): **Chạy** / **Tạm dừng** / **Chạy tiếp**. Khi sân đang phóng to, giữ Space rồi kéo chuột là dời khung nhìn,
  không chạy xe.
- **Esc**: **Dừng** (khi đang chạy hoặc đang tạm dừng giữa chừng). Đang vẽ dở một nét thì Esc kết thúc nét trước.

Sửa bất cứ gì (sân, code, robot, cài đặt) thì lần chạy sau bắt đầu lại từ đầu. Sửa sân sau một lần chạy thì ô **Kết quả** mờ đi kèm
dòng "Sân đã đổi, bấm Chạy để chấm lại". Lúc xe đang chạy thì không sửa được sân: bấm một công cụ thì xe tạm dừng trước.

## 2. Kết quả

![Ô Kết quả: Hoàn thành Có, thời gian, lý do dừng](anh/ket-qua-o.png)

- **Hoàn thành**:
  - **Có**: bất kỳ phần nào của thân xe chạm vạch đích;
  - **Không**: xe dừng trước khi chạm đích;
  - **Chạy thử**: sân chưa có đích, xe chạy để thử code, không tính hoàn thành.
- **Thời gian**: thời gian trong mô phỏng tới lúc chạm đích, dưới một phút ghi "12.34 s", từ một phút ghi kiểu đồng hồ bấm giờ "2:05.34"
  (2 phút 5,34 giây). Chưa chạm đích thì ghi "–"; lúc dừng nằm ở dòng lý do.
- Dòng dưới cho biết **vì sao dừng**:
  - **Chạm đích**;
  - **Rời vạch quá lâu**: xe ở xa mọi vạch hơn 2 giây;
  - **Ra khỏi sân**;
  - **Hết giờ**: chạy đủ **giới hạn thời gian** (mặc định 3 phút, ghi "Hết giờ (đủ 3 phút)") mà chưa chạm đích (nếu xe đứng yên thì có
    thêm "xe đứng yên từ giây …"). Đổi giới hạn: bấm vào dòng **Giới hạn thời gian ⌄** dưới nút Chạy (bấm lần nữa để đóng); tick **Không giới hạn** thì xe chạy
    tới khi chạm đích, hỏng, hoặc bạn bấm Dừng;
  - **Lỗi khi chạy code**, **Lỗi dịch code**.

  Cùng dòng đó có **lệch vạch trung bình** (mm) và số lần **mất vạch**: hai số tốt để so hai bản code.
- **Chi tiết kỹ thuật**: mức mô phỏng, seed và "dấu vết" (một mã ngắn). Hai lần chạy cùng dấu vết là giống hệt nhau từng bước.

![Sân chưa có đích: dòng nhắc vàng, kết quả Chạy thử](anh/chua-co-dich.png)

## 3. Mức mô phỏng

Robot ngoài đời không hoàn hảo. **Mức mô phỏng** chọn "đời thật" tới đâu:

| Mức | Có gì |
|---|---|
| **Mức 0 · Lý tưởng** | Không nhiễu. Mọi mắt, mọi motor giống hệt nhau. Code chạy được ở đây chưa chắc chạy ngoài đời. |
| **Mức 1 · Nhiễu tín hiệu** (mặc định) | Cảm biến có nhiễu. Mỗi mắt, mỗi motor lệch nhau một chút. Ánh sáng phòng và đèn làm nhiễu mắt hồng ngoại. Nhiều siêu âm bắn gần nhau thì nghe nhầm nhau. |
| **Mức 2 · Gần thật (trượt + pin)** | Như mức 1, thêm bánh trượt khi tăng tốc gấp hoặc cua gắt, và pin yếu dần làm motor chậm lại. |

Mở **Chỉnh từng yếu tố thật** để bật / tắt riêng từng thứ:

- Nhiễu tín hiệu cảm biến;
- Linh kiện lệch nhau (mắt, motor);
- Ánh sáng môi trường, đèn nhấp nháy;
- Siêu âm nghe nhầm tiếng vọng của nhau (khi có nhiều cái);
- Bánh trượt (ma sát sàn);
- Pin yếu dần, sụt áp khi tải;
- **Pin lúc bắt đầu** (5 đến 100 %) và **Pin hết nhanh hơn** (×1 là thật; ×10, ×100, ×1000 để thấy pin yếu mà không phải chờ lâu);
- **Mặt sàn**: giấy / bìa, bê tông, thảm cao su, sàn bóng có bụi. Sàn càng trơn bánh càng dễ trượt.

Hai ô bên dưới: **Nhiệt độ** (đổi tốc độ âm thanh, nên ảnh hưởng siêu âm) và **Ánh sáng phòng** (0 = tối, 0,4 = nắng chiếu vào).

![Mục Mô phỏng với Chỉnh từng yếu tố thật đang mở](anh/muc-mo-phong.png)

## 4. Số ngẫu nhiên (seed)

Nhiễu được tạo từ một con số gọi là **seed** (ô **Số ngẫu nhiên (seed)**).

- Cùng sân, cùng robot, cùng code, cùng mức và **cùng seed** thì chạy lại ra **y hệt**.
- **Đổi seed** là có một lần chạy khác, với nhiễu khác.

Muốn biết code có chắc không, chạy với vài seed khác nhau. Muốn cả lớp so công bằng, dùng chung một seed.

## 5. Cảm biến và Serial Monitor

Kéo cột bên phải xuống dưới:

- **Cảm biến**: mỗi mắt một cột, số dưới cột là mắt đang báo gì (0 / 1, hoặc điện áp với mắt ra analog); siêu âm đo được bao nhiêu cm (chữ "nghe nhầm" nếu bắt
  nhầm tiếng vọng); mỗi motor chạy bao nhiêu phần trăm; điện áp pin; dòng **BÁNH ĐANG TRƯỢT** khi trượt.
- **Serial Monitor**: chữ code in ra bằng `Serial.print`.

![Cảm biến và Serial Monitor](anh/serial.png)

## Đọc tiếp

[Cho giáo viên](cho-giao-vien.md) · [Câu hỏi thường gặp](cau-hoi-thuong-gap.md)
