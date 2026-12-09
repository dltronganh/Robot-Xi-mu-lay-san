# Cho giáo viên

[← Mục lục](README.md)

Gợi ý dùng Robot Xi-mu-lây-sần trong lớp: chuẩn bị, tiết học mẫu, bài tập, cách chấm. Không cần robot thật, không cần cài đặt; mỗi học
sinh (hoặc mỗi nhóm) một máy tính có trình duyệt.

## 1. Chuẩn bị trước giờ học

1. Tự làm thử [Bắt đầu nhanh](bat-dau-nhanh.md) một lần (5 phút).
2. Vẽ sân bài tập: [Công cụ làm sân](ban-do-cong-cu.md). Bắt đầu từ menu **Sân** → **Sân trống** (hoặc **Cỡ sân…** để đặt đúng
   cỡ bạt của trường). Nhớ đặt **Xe** và **Đích** (nhóm **Đặt**), nếu không kết quả chỉ là "Chạy thử".
3. **Lưu sân vào máy** (tên tệp tự theo tên sân và ngày; [Lưu sân](ban-do-luu.md)), gửi cho học sinh ([Tải lên](ban-do-tai-len.md)).
4. Ghi kèm cho học sinh: code mẫu nào, **mức mô phỏng** nào, **seed** nào (tệp sân không chứa những thứ này).

Không muốn tự vẽ: dùng sân mẫu hoặc bốn sân thử trong menu **Sân**.

## 2. Một tiết học mẫu (45 phút)

| Phút | Việc |
|---|---|
| 0–5 | Giới thiệu robot dò line: mắt hồng ngoại thấy vạch đen, hai bánh chạy nhanh chậm khác nhau để rẽ. |
| 5–15 | Cả lớp làm [Bắt đầu nhanh](bat-dau-nhanh.md): sân thử góc vuông, code nâng cao, bấm Chạy. |
| 15–30 | Bài tập 1 hoặc 2 bên dưới, theo nhóm. Ghi kết quả vào bảng. |
| 30–40 | Mỗi nhóm báo cáo: đổi gì, kết quả ra sao, vì sao. |
| 40–45 | Tổng kết: mô phỏng khác đời thật ở đâu (mức mô phỏng), vì sao phải thử nhiều lần (seed). |

## 3. Bài tập

Mỗi bài làm được trong một tiết.

1. **So code Cơ bản và Nâng cao.** Mở **Sân thử: góc nhọn**. Chạy **Dò line cơ bản (P)**, rồi **Dò line nâng cao**. Bản nào hoàn
   thành? Bản cơ bản hỏng ở đâu? Đọc code nâng cao, tìm đoạn xử lý góc gấp.
2. **Đổi mức mô phỏng.** Giữ nguyên sân, code và seed. Chạy ở **Mức 0**, **Mức 1**, **Mức 2**. Ghi thời gian, lệch vạch trung bình, số
   lần mất vạch. Bật / tắt từng yếu tố trong **Chỉnh từng yếu tố thật** để tìm yếu tố nào làm code hỏng.
3. **Một lần chạy chưa đủ.** Ở mức 1, chạy cùng code với 5 seed khác nhau. Bao nhiêu lần hoàn thành? Vì sao nên thử nhiều seed?
4. **Đổi khoảng cách bánh.** Ở Xưởng Cơ khí, đổi **Khoảng cách hai bánh**. Xem "Quay tại chỗ" đổi thế nào rồi chạy lại. Xe lắc nhiều
   hơn hay ít hơn? Chỉnh `KP` cho hợp.
5. **Chỉnh hệ số.** Trong code cơ bản, đổi `BASE` và `KP`. Tốc độ cao hơn có luôn về đích nhanh hơn không?
6. **Pin yếu.** **Mức 2**, **Pin lúc bắt đầu** 30 %, **Pin hết nhanh hơn** ×1000. Xe chậm dần thế nào? Gắn **Mạch đo pin** ở Xưởng,
   đọc điện áp bằng `analogRead` và viết code bù tốc độ.
7. **Bút dạ và mực đen.** Vẽ một đoạn bằng màu **Bút dạ**. Mắt người thấy đen, vì sao robot không thấy?
8. **Đèn nào làm robot "mù"?** Ở mức 1, đặt một đèn ngay trên đường, 2.000 lux. Đổi **Loại đèn** giữa **Đèn LED** và **Bóng sợi đốt**,
   chạy lại cùng seed. Xem ô **Cảm biến** khi xe đi qua đèn. Vì sao cùng độ sáng mà kết quả khác?
9. **Tự vẽ sân thi.** Dùng **Thẳng**, **Nối cong**, gõ số cho đúng kích thước. Có ít nhất một góc vuông, một khe, một đoạn nét đứt. Đổi
   sân với nhóm bạn, chạy code của mình trên sân của bạn.
10. **Nền đen, vạch trắng.** Mở **Sân thử: góc vuông**, chạy **Dò line nâng cao**: hoàn thành. Đổi sân sang **Nền đen, vạch trắng**,
    chạy lại: xe chạy lạc. Sửa **một dòng** nào để xe chạy lại được? (Gợi ý: `#define LINE`.)

## 4. Cách chấm

Trang cho hai số chính:

- **Hoàn thành**: **Có** / **Không** (thân xe chạm vạch đích hay chưa).
- **Thời gian**: tới lúc chạm đích, tính trong mô phỏng nên máy nhanh hay chậm đều như nhau.

Gợi ý một cách chấm:

1. Thống nhất **sân** (gửi cùng một tệp), **mức mô phỏng** và **seed** cho cả lớp.
2. Bài **không hoàn thành**: xếp sau mọi bài hoàn thành. So với nhau bằng lý do dừng và lệch vạch trung bình.
3. Bài **hoàn thành**: xếp theo **thời gian**, ít hơn là tốt hơn.
4. Muốn chắc code không "ăn may": chạy thêm 3 đến 5 seed khác, tính số lần hoàn thành.

Kiểm lại bài học sinh: xin học sinh gửi code (dán thành tệp chữ) và mở **Chi tiết kỹ thuật** đọc mức, seed, dấu vết. Cùng sân, cùng
robot, cùng code, cùng mức và seed thì giáo viên chạy lại ra **đúng cùng dấu vết** và cùng thời gian.

Trang **chưa có** chấm thi đấu (điểm qua cổng, nhánh, luật thi): đang để làm sau.

## 5. Lưu ý trong lớp

- Bài làm tự lưu trong trình duyệt của từng máy. Phòng máy dùng chung, hoặc cửa sổ ẩn danh, thì nhắc học sinh **Lưu sân vào máy** và
  chép code ra tệp trước khi về.
- Nhiều học sinh cùng mở trang không ảnh hưởng nhau: mọi thứ chạy trên máy của từng em.
- Hết giới hạn thời gian (mặc định 3 phút) mà xe chưa chạm đích thì lượt chạy dừng với lý do **Hết giờ**. Đổi giới hạn bằng nút **Đổi**
  cạnh "Giới hạn thời gian" dưới nút Chạy (số phút, số giây, hoặc **Không giới hạn**); giới hạn lưu theo máy, không nằm trong tệp sân.

## Đọc tiếp

[Câu hỏi thường gặp](cau-hoi-thuong-gap.md) · [Mô phỏng và kết quả](muc-mo-phong.md)
