# Hướng dẫn sử dụng Robot Xi-mu-lây-sần

Robot Xi-mu-lây-sần là trang mô phỏng robot dò line, chạy ngay trong trình duyệt. Không cần cài đặt, không cần tài khoản, miễn phí.

**Mở trang:** <https://dltronganh.github.io/Robot-Xi-mu-lay-san/>

Trang có ba phần, chọn ở thanh trên cùng: **1 · Xưởng**, **2 · Code**, **3 · Sân**.

![Trang Sân: bên trái là sân, bên phải là nút Chạy và Kết quả](anh/san-tong-quan.png)

## Đọc gì trước

Mới dùng lần đầu: đọc **[Bắt đầu nhanh](bat-dau-nhanh.md)** (5 phút), rồi chọn mảng bạn cần.

| Mảng | Tệp | Trong đó có gì |
|---|---|---|
| Bắt đầu | [bat-dau-nhanh.md](bat-dau-nhanh.md) | Chạy robot lần đầu trong 5 phút |
| Code | [code.md](code.md) | Code mẫu, kiểm tra lỗi, chân nối, Serial |
| Xưởng · Cơ khí | [xuong-co-khi.md](xuong-co-khi.md) | Kích thước xe, bánh, motor, pin, mắt dò, siêu âm |
| Xưởng · Điện | [xuong-dien.md](xuong-dien.md) | Nối dây, bảng dây để lắp robot thật |
| Bản đồ · Công cụ | [ban-do-cong-cu.md](ban-do-cong-cu.md) | Thanh công cụ ba hàng; vẽ vạch (Tay, Thẳng, Nối cong, Cong, Tròn, Lưới), Sửa, Tẩy, bắt điểm; đặt xe, đích, vật cản, đèn |
| Bản đồ · Dùng bản đồ cũ | [ban-do-dung-ban-do-cu.md](ban-do-dung-ban-do-cu.md) | Sân tự lưu, sân mẫu, sân thử, sân của bản cũ |
| Bản đồ · Lưu | [ban-do-luu.md](ban-do-luu.md) | Lưu sân thành tệp để giữ hoặc gửi cho người khác |
| Bản đồ · Tải lên | [ban-do-tai-len.md](ban-do-tai-len.md) | Mở một tệp sân có sẵn (ví dụ của giáo viên gửi) |
| Mô phỏng và kết quả | [muc-mo-phong.md](muc-mo-phong.md) | Chạy, mức mô phỏng, seed, đọc kết quả |
| Cho giáo viên | [cho-giao-vien.md](cho-giao-vien.md) | Gợi ý tiết học, bài tập, cách chấm |
| Câu hỏi thường gặp | [cau-hoi-thuong-gap.md](cau-hoi-thuong-gap.md) | Lỗi hay gặp và cách xử lý |

## Bản đồ, sân: là một

Trong trang, bản đồ đường đua được gọi là **sân**. Hướng dẫn này dùng chữ "sân" cho khớp với nút trên màn hình.

## Gửi góp ý

Gửi lại cho người đã chia sẻ trang cho bạn, hoặc mở một mục mới ở phần **Issues** của kho mã trên GitHub. Nếu báo lỗi, gửi kèm:
ảnh chụp màn hình, trình duyệt đang dùng, mức mô phỏng và seed (trong **Chi tiết kỹ thuật**), tệp sân (xem [Lưu sân](ban-do-luu.md))
và code. Có đủ những thứ này là chạy lại được y hệt lần của bạn.
