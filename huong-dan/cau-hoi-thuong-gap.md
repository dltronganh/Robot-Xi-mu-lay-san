# Câu hỏi thường gặp

[← Mục lục](README.md)

**Có phải cài gì không?**
Không. Mở trang bằng trình duyệt bản mới là dùng được (đã thử trên Chrome và Edge).

**Bài làm có được lưu không?**
Có, tự động, trong chính trình duyệt đó trên máy đó. Máy khác, trình duyệt khác, cửa sổ ẩn danh thì không. Muốn giữ chắc:
[Lưu sân vào máy](ban-do-luu.md), lưu robot ở Xưởng (**Nâng cao: tệp robot (JSON)** → **Lưu (.json)**), chép code ra một tệp chữ.

**Có nút lưu code không?**
Chưa. Bấm vào khung code, Ctrl+A, Ctrl+C, dán vào một tệp chữ (`.ino` hay `.txt`).

**Bấm Chạy mà xe không đi?**
Đọc dòng dưới ô **Kết quả**:
- "Sân chưa có đường": vẽ vạch trước ([Công cụ làm sân](ban-do-cong-cu.md));
- "Lỗi dịch ở dòng …": sang tab Code, bấm **Kiểm tra code**, sửa dòng đó ([Code](code.md)).

**Ô Kết quả ghi "Chạy thử"?**
Sân chưa có đích. Chọn công cụ **Đích**, bấm lên đường ở chỗ muốn về đích.

**Xe chạy một lúc rồi dừng, ghi "Rời vạch quá lâu" hay "Ra khỏi sân"?**
Code chưa giữ được xe trên vạch. Thử **Dò line nâng cao**, giảm tốc độ (`BASE`, `MAX_SPEED`), hoặc chỉnh `KP`. Xem thêm
[Mô phỏng và kết quả](muc-mo-phong.md#2-kết-quả).

**"Hết giờ" là sao?**
Mỗi lượt chạy có giới hạn thời gian (thời gian trong mô phỏng), mặc định **3 phút**. Hết giới hạn mà chưa chạm đích thì dừng, dòng lý do
ghi ví dụ "Hết giờ (đủ 3 phút)". Đổi giới hạn: dưới nút Chạy, bấm vào dòng **Giới hạn thời gian ⌄** (mũi tên lật lên khi mở; bấm lần nữa để đóng), gõ số phút, số giây, hoặc tick
**Không giới hạn** (khi đó xe chạy tới khi chạm đích, rời vạch, ra khỏi sân, hoặc bạn bấm Dừng). Nếu xe đứng yên, dòng lý do ghi thêm
"xe đứng yên từ giây …": thường do code dừng xe (ví dụ siêu âm thấy vật cản gần) hay xe kẹt.

**Vì sao lần này hoàn thành, lần sau lại không?**
Có thể bạn đã đổi **seed** hoặc **mức mô phỏng**. Cùng seed và cùng mọi thứ thì kết quả luôn y hệt.

**Sân lưu từ bản cũ có mở được không?**
Được. Sân cũ tự đổi sang dạng mới; sân chưa có đích được tự đặt một vạch đích gần cuối đường.
Xem [Dùng sân cũ](ban-do-dung-ban-do-cu.md#sân-lưu-từ-bản-cũ-01-đến-03).

**Mở tệp sân thì báo "Tệp này không phải tệp sân"?**
Bạn chọn nhầm tệp (ví dụ tệp robot). Sân đang có không bị đổi. Chọn lại tệp sân `.json`.

**Đổi sang nền đen thì xe chạy lạc?**
Mắt robot giờ thấy vạch sáng hơn nền. Trong code mẫu, đổi `#define LINE HIGH` thành `#define LINE LOW`.

**Lỡ xoá mất vạch?**
Bấm **Hoàn tác** (Ctrl+Z). Mọi thay đổi trên sân đều hoàn tác được, kể cả **Sân trống**. Riêng **Bắt đầu từ mẫu** ở Xưởng thì không hoàn tác được (trang
hỏi trước).

**Code ở đây có nạp được vào Arduino thật không?**
Code viết theo đúng cách của Arduino và đúng chân như **Bảng dây**, nên dùng được làm điểm bắt đầu. Nhưng trang chỉ hỗ trợ một phần ngôn
ngữ (xem [Code](code.md#6-viết-được-gì-chưa-được-gì)), và robot thật cần chỉnh lại các số vì linh kiện thật khác nhau. `LINE` trong code
mẫu là mức mắt báo khi thấy vạch đen: kiểm tra mô-đun mắt của bạn.

**Dùng trên điện thoại được không?**
Được, giao diện tự xếp lại cho màn hẹp: các công cụ nằm trên một dải kéo ngang, tuỳ chọn gập sau nút **Tuỳ chọn**, nút **Chạy** luôn ở
đáy màn hình. Vẽ sân chính xác và nối dây thì làm trên máy tính dễ hơn.

**Trên điện thoại, cuộn trang thì vẽ nhầm một vạch lên sân?**
Bản mới sửa rồi: sân mở ra đang **khoá**, kéo một ngón trên sân là cuộn trang. Muốn vẽ thì bấm **Mở khoá để vẽ** dưới sân (khi đó
một ngón vẽ, hai ngón dời và phóng sân); xong bấm **Khoá lại để cuộn**. Vạch đã lỡ vẽ: **Hoàn tác**, hoặc dùng **Tẩy**.

**Sân của tôi khác sân mẫu?**
Trang nhớ sân bạn đã sửa trong trình duyệt. Muốn sân mẫu lúc đầu: menu **Sân** → **Về sân mẫu** (hoàn tác được).

![Trang trên điện thoại](anh/dien-thoai.png)

**Camera dùng được chưa?**
Chưa, mới là bản thử, chưa dùng được với Uno.

**Làm sao về lại lúc ban đầu?**
Sân: **Sân** → **Về sân mẫu**. Code: **Code mẫu**. Robot: **Bắt đầu từ mẫu** → **Xe 5 mắt**.
