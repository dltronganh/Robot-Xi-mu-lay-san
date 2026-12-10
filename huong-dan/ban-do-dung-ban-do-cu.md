# Bản đồ: dùng sân cũ

[← Mục lục](README.md)

"Sân cũ" là sân bạn hoặc người khác đã làm từ trước. Có bốn chỗ lấy lại:

| Muốn lấy | Làm thế nào |
|---|---|
| Sân đang làm dở lần trước | Mở lại trang: sân tự hiện ra (tự lưu trong trình duyệt) |
| Sân mẫu lúc mới mở trang | Menu **Sân** → **Về sân mẫu** |
| Bốn sân thử dựng sẵn | Menu **Sân** → **Sân thử: …** |
| Sân đã lưu thành tệp `.json` | Menu **Sân** → **Mở sân từ máy…** (xem dưới) |

![Menu Sân](anh/menu-san.png)

## Sân đang làm dở

Mở lại trang trên **cùng máy, cùng trình duyệt**: sân, robot và code lần trước vẫn còn. Không cần bấm gì.
Máy khác hay trình duyệt khác thì không có: lần sau nhớ [lưu sân thành tệp](ban-do-luu.md).

## Sân mẫu và sân thử

1. Ở tab **3 · Sân**, bấm nút **Sân**.
2. Chọn **Về sân mẫu**, hoặc một trong bốn sân thử:
   - **Sân thử: góc vuông**
   - **Sân thử: góc nhọn**
   - **Sân thử: nét đứt và khe**
   - **Sân thử: góc gấp, xe đặt lệch 30°**
3. Sân đang có được thay bằng sân vừa chọn. Lỡ tay thì bấm **Hoàn tác** ở dòng nhắc dưới sân (hoặc Ctrl+Z) để lấy lại sân cũ.

Sân thử đều có sẵn đích, dùng để thử code dò line ở góc gấp, nét đứt, khe.

## Mở sân đã lưu thành tệp

1. Bấm nút **Sân** → **Mở sân từ máy…**

   ![Menu Sân, mục Mở sân từ máy](anh/mo-san-menu.png)

2. Cửa sổ chọn tệp của máy hiện ra. Chọn tệp sân (đuôi **`.json`**, ví dụ `track.json`), bấm **Open** / **Mở**.
3. Sân hiện ra, dưới sân có dòng "**Đã mở sân từ tệp.**" kèm nút **Hoàn tác** (để quay về sân trước đó).

   ![Đã mở sân từ tệp](anh/mo-san-cu.png)

## Sân lưu từ bản cũ (0.1 đến 0.3)

Sân lưu bằng các bản trước **vẫn mở được**, cả tệp `.json` lẫn sân tự lưu trong trình duyệt. Trang tự đổi sang dạng mới khi mở:

- mọi vạch giữ nguyên hình;
- sân cũ chưa có đích thì được **tự đặt một vạch đích ở gần cuối đường** (bạn dời hay xoá được bằng công cụ **Đích**);
- đèn cũ thành **Bóng sợi đốt** với số lux cho cùng mức nhiễu như trước.

Ảnh trên là một sân lưu từ bản 0.1 vừa mở: vạch đích ca-rô được tự đặt ở cuối đường.

Sau khi mở, nếu muốn gửi lại cho người khác, nên **Lưu sân vào máy** một lần nữa để có tệp dạng mới.

## Nếu báo lỗi

Mở nhầm tệp (ví dụ tệp robot, hay tệp không phải của trang này) thì dưới ô **Kết quả** hiện dòng báo, ví dụ
"Tệp này không phải tệp sân (định dạng robot-v2, …)". Sân đang có **không bị đổi**. Chọn lại đúng tệp sân.

![Báo lỗi khi mở nhầm tệp robot](anh/mo-san-sai-tep.png)

## Đọc tiếp

[Lưu sân](ban-do-luu.md) · [Tải lên sân người khác gửi](ban-do-tai-len.md)
