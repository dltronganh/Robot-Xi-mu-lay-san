# Robot Xi-mu-lây-sần

Mô phỏng robot chạy ngay trong trình duyệt: miễn phí, mở, không cần cài đặt hay tài khoản. Bài đầu tiên là robot dò line
(robot chạy theo vạch kẻ trên sàn). Bạn vẽ đường đua, viết code kiểu Arduino, lắp robot, rồi thả robot xuống và xem nó chạy.

**Dùng ngay:** <https://dltronganh.github.io/Robot-Xi-mu-lay-san/>

## Hướng dẫn sử dụng

**[Mục lục hướng dẫn](huong-dan/README.md)**: từng bước, có ảnh, viết cho giáo viên và học sinh.

- [Bắt đầu nhanh (5 phút)](huong-dan/bat-dau-nhanh.md)
- [Code](huong-dan/code.md) · [Xưởng · Cơ khí](huong-dan/xuong-co-khi.md) · [Xưởng · Điện](huong-dan/xuong-dien.md)
- Bản đồ (sân): [Công cụ làm sân](huong-dan/ban-do-cong-cu.md) · [Dùng sân cũ](huong-dan/ban-do-dung-ban-do-cu.md) ·
  [Lưu sân](huong-dan/ban-do-luu.md) · [Tải lên sân có sẵn](huong-dan/ban-do-tai-len.md)
- [Mô phỏng và kết quả](huong-dan/muc-mo-phong.md) · [Cho giáo viên](huong-dan/cho-giao-vien.md) ·
  [Câu hỏi thường gặp](huong-dan/cau-hoi-thuong-gap.md)

![Trang Sân: sân bên trái, nút Chạy và Kết quả bên phải](huong-dan/anh/san-tong-quan.png)

## Ba phần

- **1 · Xưởng**: chỉnh kích thước xe, bánh, motor, pin, số mắt dò line, gắn tới ba cảm biến siêu âm; nối dây trên sơ đồ bo Arduino.
  Bảng dây dùng được để lắp robot thật.
- **2 · Code**: viết code kiểu Arduino (C) cho bo Uno, có hai bài dò line mẫu (cơ bản và nâng cao) để so sánh.
- **3 · Sân**: vẽ vạch (tay, thẳng, cung nối tiếp, đường cong, vòng tròn, lưới; bắt điểm, gõ số), sửa bằng tay nắm, tẩy; đặt xe,
  vạch đích, vật cản, đèn; chọn mức mô phỏng từ "lý tưởng" tới "gần thật"; bấm **Chạy** và xem kết quả.

## Góp ý

Gửi lại cho người đã chia sẻ trang cho bạn, hoặc mở một mục ở phần **Issues** của kho mã này. Báo lỗi thì gửi kèm ảnh chụp, mức mô
phỏng, seed, tệp sân và code.

## Chạy trên máy

Dự án chỉ gồm HTML, CSS và JavaScript, không cần bước build. Trình duyệt cần một máy chủ web tĩnh để nạp các mô-đun (mở thẳng tệp
`index.html` sẽ không chạy). Ví dụ với Python, trong thư mục này:

```
python -m http.server 8066
```

Rồi mở <http://localhost:8066/>.

## Giấy phép

Robot Xi-mu-lây-sần miễn phí và mở cho mọi người, kể cả dùng để kinh doanh. Nếu bạn sửa, hãy chia sẻ lại phần đã sửa:

- **Phần mềm: MPL-2.0** (tệp `LICENSE`). Sửa tệp nào thì công khai tệp đó.
- **Giáo án: CC BY-SA 4.0** (`LICENSES/CC-BY-SA-4.0.txt`). Ghi công, và chia sẻ bản sửa theo cùng giấy phép.
- **Thiết kế robot: CERN-OHL-W v2** (`LICENSES/CERN-OHL-W-2.0.txt`). Sửa thiết kế thì công khai phần sửa; ai bán robot làm theo
  thiết kế phải chỉ chỗ tải thiết kế.

Thư viện bên thứ ba giữ giấy phép riêng của chúng, xem `CREDITS.md`.
