# Robot Xi-mu-lây-sần

Mô phỏng robot chạy ngay trong trình duyệt: miễn phí, mở, không cần cài đặt hay tài khoản. Bài đầu tiên là robot dò line
(robot chạy theo vạch kẻ trên sàn). Bạn vẽ đường đua, viết code kiểu Arduino, lắp robot, rồi thả robot xuống và xem nó chạy.

**Dùng ngay:** <https://dltronganh.github.io/Robot-Xi-mu-lay-san/>

**Hướng dẫn sử dụng đầy đủ (có ảnh, bài tập cho lớp, câu hỏi thường gặp): [HUONG_DAN.md](HUONG_DAN.md)**

![Sân mẫu sau khi robot về đích](assets/huong-dan/01-san-chay-xong.png)

## Ba phần

- **1 · Code**: viết code kiểu Arduino (C) cho bo Uno, có hai bài dò line mẫu (cơ bản và nâng cao) để so sánh.
- **2 · Sân**: vẽ đường (liền, đứt, khe; bắt điểm vào lưới, có số đo khi vẽ), đặt xe, vạch đích, vật cản, đèn (loại đèn và lux); chọn mức mô phỏng từ "lý tưởng" tới "gần thật" (nhiễu cảm biến,
  linh kiện lệch nhau, bánh trượt, pin yếu); bấm **Chạy** và xem kết quả.
- **3 · Xưởng**: chỉnh kích thước xe, bánh, motor, pin, số mắt dò line, gắn tới ba cảm biến siêu âm; nối dây trên sơ đồ bo Arduino.
  Bảng dây dùng được để lắp robot thật.

## Bắt đầu trong 5 phút

1. Mở trang.
2. Tab **2 · Sân** → nút **Sân** → **Sân thử: góc vuông**.
3. Tab **1 · Code** → **Code mẫu** → **Dò line nâng cao (PD, góc gấp, khe)**.
4. Quay lại tab **2 · Sân**, bấm **Chạy** (đổi **Tốc độ** sang **nhanh nhất** nếu muốn).
5. Xem ô **Kết quả**: **Hoàn thành** (xe chạm vạch đích) và **Thời gian**. Rồi thử lại với **Dò line cơ bản (P)**.

Bài làm tự lưu trong trình duyệt. Chi tiết từng nút, ý nghĩa mức mô phỏng, seed và gợi ý bài tập: [HUONG_DAN.md](HUONG_DAN.md).

## Góp ý

Gửi lại cho người đã chia sẻ trang cho bạn, hoặc mở một mục ở phần **Issues** của kho mã này. Báo lỗi thì gửi kèm ảnh chụp, mức mô
phỏng, seed, tệp sân và code (xem [HUONG_DAN.md, Gửi góp ý](HUONG_DAN.md#gửi-góp-ý)).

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
