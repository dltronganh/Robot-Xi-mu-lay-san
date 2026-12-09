# Hướng dẫn sử dụng Robot Xi-mu-lây-sần

Robot Xi-mu-lây-sần là phần mềm mô phỏng robot chạy ngay trong trình duyệt. Bạn vẽ đường đua, viết code kiểu Arduino, lắp
robot, rồi bấm **Chạy** để xem robot dò line có về đích không. Không cần cài đặt, không cần tài khoản, miễn phí.

Trang có ba phần, chọn ở thanh trên cùng: **1 · Code**, **2 · Sân**, **3 · Xưởng**. Nút hình mặt trăng / mặt trời ở góc phải đổi
giao diện sáng / tối.

Mục lục:
[Bắt đầu trong 5 phút](#bắt-đầu-trong-5-phút) ·
[Sân](#2--sân) ·
[Code](#1--code) ·
[Xưởng](#3--xưởng) ·
[Gợi ý bài tập cho lớp](#gợi-ý-bài-tập-cho-lớp) ·
[Câu hỏi thường gặp](#câu-hỏi-thường-gặp) ·
[Gửi góp ý](#gửi-góp-ý)

---

## Bắt đầu trong 5 phút

1. **Mở trang.** Lần đầu mở, trang đã có sẵn một sân mẫu, một robot 5 mắt và code dò line.
2. **Chọn sân.** Vào tab **2 · Sân**, bấm nút **Sân** (góc phải thanh công cụ), chọn **Sân thử: góc vuông**.
3. **Chọn code.** Vào tab **1 · Code**, bấm **Code mẫu**, chọn **Dò line nâng cao (PD, góc gấp, khe)**. Dòng dưới khung code báo
   "Code không lỗi" là được.
4. **Chạy.** Quay lại tab **2 · Sân**, bấm **Chạy**. Muốn nhanh thì đổi **Tốc độ** sang **nhanh nhất**.
5. **Xem kết quả.** Ô **Kết quả** bên phải cho biết robot **Hoàn thành** chưa (chạm vạch đích ca-rô) và mất bao nhiêu **Thời gian**.

Rồi thử đổi sang **Dò line cơ bản (P)** và chạy lại trên cùng sân: hai bản code khác nhau thế nào?

![Sân mẫu sau khi robot về đích: bên trái là sân, bên phải là nút Chạy, mức mô phỏng và kết quả](assets/huong-dan/01-san-chay-xong.png)

---

## 2 · Sân

Sân là nơi vẽ đường đua và cho robot chạy. Sân nhìn từ trên xuống, đơn vị là milimét.

### Công cụ làm sân

Thanh công cụ có sáu nút, mỗi lúc chọn một:

| Nút | Làm gì |
|---|---|
| **Vẽ đường** | Vẽ vạch cho robot chạy, theo **Cách vẽ** đã chọn (xem dưới). Mỗi vạch là một mảnh riêng, đặt đâu cũng được; ô đỏ là đầu cuối của một vạch: bắt đầu vẽ ở ô đỏ thì vẽ tiếp vạch đó. |
| **Xe xuất phát** | Kéo thân xe để dời. Kéo chấm tròn ở mũi xe để xoay (bắt góc mỗi 15°, giữ Shift để xoay tự do). Bấm chỗ khác trên sân để đưa xe tới đó. Có ô gõ **Vị trí x**, **y**, **Hướng** và nút **Xoay trái 15°**, **Xoay phải 15°**. |
| **Đích** | Bấm lên đường để đặt vạch đích ca-rô: vạch tự nằm cắt ngang đường. Kéo để dời; **Xoay trái / phải 15°**, ô **Bề ngang vạch**, nút **Xoá đích**. Mỗi sân một đích; bất kỳ phần nào của thân xe chạm vạch là **hoàn thành**. Sân chưa có đích thì xe vẫn chạy để thử code, nhưng không tính hoàn thành (có dòng nhắc dưới nút Chạy). |
| **Vật cản** | Kéo ở chỗ trống để thêm một hộp. Bấm vào hộp để chọn, kéo để dời. Robot có siêu âm sẽ "thấy" vật cản. |
| **Đèn** | Bấm chỗ trống để thêm một đèn. Chọn **Loại đèn** và **Độ sáng trên sàn** (lux). Đèn chiếu vào làm mắt hồng ngoại bị nhiễu (từ mức mô phỏng 1), tuỳ loại đèn (xem dưới). |
| **Tẩy** | Rê chuột lên vạch: phần sắp xoá **sáng đỏ**. Bấm để xoá **một đoạn** (một cạnh thẳng, một cung, một đường cong, một nét tay); xoá đoạn ở giữa thì vạch **tách đôi**. **Shift + bấm** (hoặc bật nút **Xoá cả vạch**, tiện trên điện thoại) xoá cả vạch. Lưới và vòng tròn xoá cả cái. Tẩy cũng xoá đích, đèn, vật cản. Mỗi lần xoá là một bước hoàn tác. |

### Cách vẽ

Khi chọn **Vẽ đường**, hàng tuỳ chọn có **Cách vẽ**:

- **Tay**: kéo chuột hoặc ngón tay, vạch đi theo tay.
- **Thẳng**: bấm từng điểm, mỗi lần bấm là một đoạn thẳng. Trong lúc vẽ có thể **gõ số**: gõ độ dài (mm), bấm **Tab** để gõ góc quay
  (độ, dương là quay trái so với đoạn trước), rồi **Enter** để đặt điểm. **Chuột phải** hoặc **Backspace**: bỏ điểm vừa đặt (nút
  **Lùi điểm**). Xong: **Enter**, **Esc**, bấm đúp, bấm lại điểm cuối, bấm vào điểm đầu để khép vòng, hoặc nút **Xong nét**. Cả vạch
  vừa vẽ là một bước **Hoàn tác**.
- **Nối cong**: bấm ở ô đỏ của một vạch có sẵn, rồi bấm điểm cuối: vạch nối tiếp bằng một **cung tròn** không gãy góc (tiếp tuyến với
  đoạn trước). Bấm tiếp để nối thêm cung. Vạch mới thì đoạn đầu là đoạn thẳng.
- **Cong**: mỗi đường cong cần hai lần bấm: **điểm uốn** (đường cong bị kéo về phía điểm này) rồi **điểm cuối**.
- **Tròn**: bấm **tâm**, rồi bấm để chốt **bán kính**.
- **Sửa**: hiện các **tay nắm** trên mọi vạch đã vẽ. Ô vuông: dời một điểm (các cạnh hai bên đi theo). Chấm tròn trên cung: đổi độ cong
  (bán kính). Hình thoi trên đường cong: kéo tay nắm cong. Vòng tròn: ô vuông ở tâm để dời, chấm tròn để đổi bán kính. Lưới: ô vuông ở
  góc để dời, chấm tròn ở góc đối diện để đổi số ô, hình thoi để đổi cỡ ô. Mỗi lần kéo là một bước hoàn tác.
- **Lưới**: vạch kẻ ô bàn cờ như sân RoboCup Junior. Bấm **một góc**, bấm để chốt **bề ngang và hướng**, bấm để chốt **bề sâu**; số ô làm
  tròn theo **Cỡ ô** (mặc định 300 mm).

**Cua gắt:** khi vẽ cung, đường cong hay vòng tròn, bong bóng hiện **bán kính R**. Đoạn có R dưới 100 mm được tô **cam** trên sân (cua
gắt), dưới 75 mm tô cam đậm (dưới mức tối thiểu của luật thi RobotChallenge). Bong bóng cũng nhắc khi R nhỏ hơn khoảng cách từ mắt dò
tới trục bánh của xe.

### Bắt điểm

Hàng **Bắt điểm** có bốn nút bật / tắt (bật là tô xanh):

- **Đầu mút**: dính vào đầu và cuối các vạch đã vẽ, để nối liền hoặc khép vòng.
- **Góc 15°**: góc quay mỗi 15°, đo từ đoạn trước (đoạn đầu tiên đo từ trục ngang).
- **Độ dài 10 mm**: độ dài đoạn thẳng tròn 10 mm (mặc định tắt).
- **Lưới**: dính vào lưới ẩn (xem dưới).

Khi nhiều loại cùng hợp, **Đầu mút** được ưu tiên, rồi **Góc** (độ dài làm tròn theo bước lưới), rồi **Lưới**. Giữ **Shift** để tạm tắt
hết.

### Bắt điểm vào lưới

Sân có sẵn một **lưới ẩn** (không vẽ ra), mặc định mỗi ô 10 mm. Đầu và cuối mỗi nét vẽ, vị trí xe, đèn, góc vật cản và đích (khi không
đặt lên đường) đều **dính vào điểm lưới** cho thẳng hàng, gọn số. Lúc đang vẽ, một vòng tròn tím cho biết nét sẽ dừng ở đâu, và một
**bong bóng số đo** cạnh con trỏ ghi **Dài … mm** (độ dài nét đang vẽ) và **Quay …°** (nét này quay bao nhiêu so với đoạn trước; dương là
quay trái). Trên điện thoại bong bóng nằm ở mép trên sân, không bị ngón tay che.

Giữ **Shift** khi kéo để đặt tự do (không bắt lưới). Đổi cỡ ô lưới (10 / 20 / 50 / 100 mm) hoặc tắt hẳn trong menu **Sân**.

Khi đang chọn một đèn, vật cản hoặc xe: phím mũi tên để dời, **Delete** để xoá, **Q** và **E** để xoay xe. Đèn và vật cản còn có
nút **Thêm … giữa sân** và **Danh sách …** để làm bằng bàn phím.

### Đèn: loại đèn và lux

Độ sáng ghi bằng **lux**: ánh sáng rơi xuống sàn chỗ xe, đo được bằng máy đo lux (hay ứng dụng đo sáng trên điện thoại). Phòng học
khoảng 300–500 lux; dưới đèn bàn 1.000–2.000 lux; nắng chiếu qua cửa sổ hàng chục nghìn lux.

Nhưng lux đo theo **mắt người**, còn mắt dò line nhìn **hồng ngoại**. Cùng một số lux, mỗi loại đèn cho lượng hồng ngoại rất khác:

| Loại đèn | Hồng ngoại trên mỗi lux | Mắt dò bị ảnh hưởng |
|---|---|---|
| **Đèn LED** | gần như không có | gần như không |
| **Đèn huỳnh quang (đèn tuýp)** | rất ít | rất ít |
| **Nắng qua cửa sổ** | có | rõ khi nắng gắt (vì lux rất lớn) |
| **Đèn halogen**, **Bóng sợi đốt** | nhiều nhất | rõ, kể cả đèn bàn |

Khi chọn một đèn, dòng bên cạnh cho biết mắt dò nhận thêm bao nhiêu hồng ngoại. Con số này là **giả định** có cơ sở (định luật bức xạ
Planck cho bóng sợi đốt và nắng, đo phổ đèn LED), chưa đo trên kit thật. Bài học: muốn robot ít bị nhiễu, dùng đèn LED, hoặc che
"váy" quanh mắt dò.

### Kiểu vạch

Khi chọn **Vẽ đường**, hàng tuỳ chọn bên dưới có:

- **Kiểu vạch**: **Liền**, **Đứt** (40 mm vạch, 30 mm trống), **Bỏ trống** (đoạn không kẻ vạch: xe phải tự đi qua, dùng để làm khe).
- **Màu vạch**: **Mực đen** (mắt hồng ngoại thấy rõ) hoặc **Bút dạ** (mắt người thấy đen, nhưng mắt hồng ngoại gần như không thấy,
  giống ngoài đời).
- **Bề rộng**: 10 đến 40 mm, mặc định 20 mm.
- **Xoá hết đường**. Muốn xoá một phần thì dùng **Tẩy**, hoặc **Hoàn tác** ngay sau khi vẽ.

### Hoàn tác

Mọi thay đổi trên sân đều hoàn tác được: nút **Hoàn tác** (Ctrl+Z) và **Làm lại** (Ctrl+Y). Sau một bước lớn (xoá hết đường, về sân
mẫu, mở sân thử) sẽ hiện một dòng nhắc ở cuối sân, có nút **Hoàn tác** ngay đó.

### Menu Sân

Nút **Sân** ở góc phải thanh công cụ:

- **Về sân mẫu**: sân lúc mới mở trang.
- **Sân thử**: bốn sân dựng sẵn để thử code dò line: **góc vuông**, **góc nhọn**, **nét đứt và khe**, **góc gấp, xe đặt lệch 30°**.
- **Lưu sân vào máy**: tải sân về thành tệp `.json`. Giáo viên có thể vẽ một sân rồi gửi tệp này cho cả lớp.
- **Mở sân từ máy…**: mở lại tệp `.json` đã lưu. Sân lưu từ bản cũ (chưa có đích) được tự đặt một vạch đích ở gần cuối đường.
- **Nền trắng, vạch đen** / **Nền đen, vạch trắng**: đổi màu sân. Nền đen thì mọi vạch đen đổi thành **Mực trắng** (kiểu sân Robotrace).
  Mắt hồng ngoại khi đó thấy vạch **sáng** hơn nền, nên code dò line phải đảo lại (ví dụ đổi mức `LINE`).
- **Bắt điểm vào lưới 10 / 20 / 50 / 100 mm**, **Không bắt điểm vào lưới**: cỡ ô của lưới ẩn (xem trên). Lựa chọn này lưu trong trình
  duyệt, không lưu trong tệp sân.

![Menu Sân: về sân mẫu, bốn sân thử, lưu và mở sân](assets/huong-dan/02-menu-san.png)

### Chạy

- **Chạy** / **Tạm dừng** / **Chạy tiếp**: một nút, bấm lại để đổi.
- **Dừng**: dừng hẳn, đưa xe về chỗ xuất phát (vẫn giữ kết quả lần vừa chạy).
- **+10 ms**: chạy thêm 10 mili giây rồi dừng, để xem từng bước.
- **Tốc độ**: **×1** (bằng thời gian thật), **×4**, **nhanh nhất**.

Sửa bất cứ gì (sân, code, robot) thì lần chạy sau bắt đầu lại từ đầu.

### Mức mô phỏng

Robot ngoài đời không hoàn hảo. Mức mô phỏng cho bạn chọn "đời thật" tới đâu:

| Mức | Có gì |
|---|---|
| **Mức 0 · Lý tưởng** | Không nhiễu. Mọi mắt, mọi motor giống hệt nhau. Code "cứng" chạy được ở đây chưa chắc chạy ngoài đời. |
| **Mức 1 · Nhiễu tín hiệu** (mặc định) | Cảm biến có nhiễu. Mỗi mắt, mỗi motor lệch nhau một chút. Ánh sáng phòng và đèn ảnh hưởng mắt hồng ngoại. Nhiều siêu âm bắn gần nhau thì nghe nhầm nhau. |
| **Mức 2 · Gần thật (trượt + pin)** | Như mức 1, thêm bánh trượt khi tăng tốc gấp hoặc cua gắt, và pin yếu dần làm motor chậm lại. |

Mở **Chỉnh từng yếu tố thật** để bật / tắt riêng từng thứ:

- **Nhiễu tín hiệu cảm biến**
- **Linh kiện lệch nhau (mắt, motor)**
- **Ánh sáng môi trường, đèn nhấp nháy**
- **Siêu âm nghe nhầm tiếng vọng của nhau (khi có nhiều cái)**
- **Bánh trượt (ma sát sàn)**
- **Pin yếu dần, sụt áp khi tải**
- **Pin lúc bắt đầu** (5 đến 100 %), **Pin hết nhanh hơn** (×1 là thật; ×10, ×100, ×1000 để xem pin yếu mà không phải chờ lâu).
- **Mặt sàn**: giấy / bìa, bê tông, thảm cao su, sàn bóng có bụi. Sàn càng trơn, bánh càng dễ trượt.

Thêm hai ô ngoài cùng: **Nhiệt độ** (làm thay đổi tốc độ âm thanh, nên ảnh hưởng siêu âm) và **Ánh sáng phòng** (0 = tối, 0,4 =
nắng chiếu vào).

![Bảng bên phải với mục Chỉnh từng yếu tố thật đang mở](assets/huong-dan/04-muc-mo-phong.png)

### Số ngẫu nhiên (seed)

Nhiễu trong mô phỏng được tạo từ một con số gọi là **seed**. Cùng sân, cùng robot, cùng code, cùng mức và cùng seed thì chạy lại ra
**y hệt** (cùng nhiễu, cùng kết quả). Đổi seed là có một "lần chạy khác" với nhiễu khác. Muốn biết code có chắc chắn không, hãy chạy
với vài seed khác nhau.

### Kết quả

- **Hoàn thành**: **Có** (thân xe chạm vạch đích) hoặc **Không**. Sân chưa có đích thì ghi **Chạy thử**: xe chạy để thử code, không
  tính hoàn thành.
- **Thời gian**: thời gian trong mô phỏng tới lúc chạm đích (không phải thời gian bạn chờ).
- Dòng bên dưới cho biết lý do dừng: **Chạm đích**, **Rời vạch quá lâu** (xa mọi đoạn vạch hơn 2 giây), **Ra khỏi sân**, **Hết giờ** (3 phút), **Lỗi khi chạy code**,
  **Lỗi dịch code**; cùng với **lệch vạch trung bình** (mm) và số lần **mất vạch**.
- **Chi tiết kỹ thuật**: mức mô phỏng, seed và "dấu vết" (một mã ngắn). Hai lần chạy có cùng dấu vết là giống hệt nhau từng bước.

Ô **Cảm biến** cho thấy từng mắt đang đọc gì, siêu âm đo được bao nhiêu cm (có chữ "nghe nhầm" nếu bắt nhầm tiếng vọng), mỗi motor
đang chạy bao nhiêu phần trăm, điện áp pin, và báo **BÁNH ĐANG TRƯỢT**. Ô **Serial Monitor** hiện những gì code in ra bằng
`Serial.print`.

![Sân thử nét đứt và khe, chạy với code nâng cao](assets/huong-dan/05-san-thu-net-dut.png)

---

## 1 · Code

Viết code cho robot bằng ngôn ngữ kiểu Arduino (C), có `setup()` và `loop()` như Arduino thật.

### Viết được gì, chưa được gì

Mở **Hỗ trợ một phần Arduino C: xem danh sách** ở bảng bên phải.

- **Có:** biến, mảng, hàm, `if` / `while` / `for` / `switch`, `pinMode`, `digitalRead` / `digitalWrite`, `analogRead` /
  `analogWrite`, `millis`, `delay`, `pulseIn`, `Serial`.
- **Chưa có:** con trỏ, `String`, thư viện ngoài (`#include` thư viện).

Đây là bản mô phỏng ở mức chân của bo Arduino Uno: code đọc / ghi đúng các chân như trên bo thật.

### Code mẫu

Nút **Code mẫu** có ba bài:

- **Dò line cơ bản (P)**: bài ngắn, lái theo độ lệch của line (điều khiển P). Dễ đọc, hợp để bắt đầu.
- **Dò line nâng cao (PD, góc gấp, khe)**: tính vị trí line bằng trung bình có trọng số các mắt; lái bằng PD (thêm khâu D cho bớt lắc);
  lệch nhiều thì chạy chậm lại; gặp góc gấp thì quay tại chỗ; mất line ở khe hay nét đứt thì đi thẳng một đoạn, vẫn không thấy thì
  lùi lại và quét hai bên. Có siêu âm phía trước thì dừng trước vật cản.
- **Đo siêu âm (mọi cảm biến đang gắn)**: đọc lần lượt từng siêu âm đang gắn trên robot, in khoảng cách ra Serial.

Nếu khung đang có code bạn tự viết, trang sẽ hỏi trước khi thay bằng code mẫu.

Đầu mỗi code mẫu có các hằng số để chỉnh, ví dụ `BASE` (tốc độ nền) và `KP` (độ gắt khi lái) trong bản cơ bản; `MAX_SPEED`,
`MIN_SPEED`, `KP`, `KD` trong bản nâng cao.

![Tab Code với menu Code mẫu đang mở, bên phải là bảng chân robot](assets/huong-dan/03-code-mau.png)

### Kiểm tra code

Bấm **Kiểm tra code** để dịch thử. Có lỗi thì dòng dưới khung báo **Dòng … : …** và tô sáng dòng lỗi. Không lỗi thì báo
"Code không lỗi. Sang tab Sân để chạy." Code được lưu tự động khi bạn gõ.

Bảng **Robot nối vào chân nào** bên phải cho biết mỗi linh kiện nối vào chân nào của bo. Mắt dò line đánh số từ trái sang phải
(mắt 0 là mắt bên trái). Đổi dây ở tab Xưởng thì bảng này đổi theo, và **code phải sửa theo** cho khớp chân.

### Serial

Dùng `Serial.begin(9600);` trong `setup()`, rồi `Serial.print(...)` / `Serial.println(...)`. Chữ in ra hiện ở ô **Serial Monitor**
trong tab Sân khi chạy.

---

## 3 · Xưởng

Xưởng là nơi lắp robot. Có hai phần: **Cơ khí** và **Điện**. Nút **Bắt đầu từ mẫu** cho chọn nhanh **Xe 2 mắt**, **Xe 3 mắt** hoặc
**Xe 5 mắt** (thay robot đang chỉnh, không hoàn tác được nên trang sẽ hỏi trước).

### Cơ khí

Hình robot nhìn từ trên xuống, có kích thước. Gốc toạ độ là **tâm trục bánh** (chấm cam): xe quay tại chỗ quanh điểm này. Mọi vị trí
tính bằng mm từ đó.

Bảng bên phải, mỗi ô có thanh kéo và ô gõ số:

- **Thân xe**: Dài, Rộng, Trục bánh cách đuôi xe, Bánh tự lựa cách đuôi xe.
- **Bánh xe**: Khoảng cách hai bánh, Đường kính bánh, **Động cơ** (motor TT vàng 1:48), **Pin** (4 pin AA kiềm 6 V, 4 pin AA sạc
  4,8 V, 2 pin 18650 7,2 V).
- **Thanh cảm biến dò line**: Số mắt (1 đến 8), Khoảng cách mắt, Cách trục bánh về phía trước, Lệch sang trái, Độ cao lắp so với sàn,
  **Loại mắt** (TCRT5000 ra số, hoặc kiểu QTR-A ra analog).
- **Gắn thêm**: **Siêu âm trước / bên trái / bên phải** (HC-SR04, chọn bất kỳ), **Mạch đo pin** (chia áp vào chân analog, để code
  đọc điện áp pin), **Camera** (bản thử, chưa dùng được với Uno).
- **Siêu âm: vị trí và hướng**: chỗ gắn và hướng nhìn của từng siêu âm.

Dưới hình là bảng số **tự tính từ kích thước**: tốc độ tối đa, tốc độ quay tại chỗ, bán kính quay khi một bánh đứng yên, đường cong khi
hai bánh lệch 10 %, phần trọng lượng đè lên bánh chủ động, khoảng cách từ mắt tới trục. Kéo thử một thanh và xem các con số đổi theo.

![Xưởng Cơ khí: hình robot có kích thước, bảng số tự tính, các thanh chỉnh bên phải](assets/huong-dan/06-xuong-co-khi.png)

### Điện

Sơ đồ nối dây: linh kiện bên trái, bo Arduino Uno bên phải.

- **Nối dây**: bấm một cổng linh kiện (chấm bên trái), rồi bấm một chân bo. Chân hợp lệ có viền xanh lá. Hoặc kéo từ cổng sang chân,
  hoặc chọn chân trong **Bảng dây**.
- Cổng nào **cần PWM** hay **cần analog** thì chỉ chân phù hợp mới chọn được. Chân có dấu `~` là chân có PWM.
- Nguồn (5V, GND, VIN) được nối sẵn, chưa cần vẽ.
- **Tự nối các cổng còn trống** và **Gỡ hết dây**.
- Đưa chuột vào một linh kiện hay một chân: dây của nó nổi lên, dây khác mờ đi.

**Ba siêu âm**: có thể gắn tới ba cái (trước, trái, phải). Nhiều siêu âm bắn gần cùng lúc sẽ nghe nhầm tiếng vọng của nhau, như
ngoài đời. Trong code, hãy đo lần lượt, mỗi lần cách nhau 60 ms (xem code mẫu **Đo siêu âm**).

**Bảng dây (dùng để lắp robot thật)**: bảng bên phải liệt kê từng cổng linh kiện và chân bo. In bảng này ra là có danh sách nối dây
để lắp robot thật giống hệt robot trong mô phỏng.

Cuối trang Xưởng có danh sách kiểm tra: báo **Lỗi** hoặc **Lưu ý** (ví dụ cổng chưa nối dây, hết chân trên bo, bánh tự lựa đặt sai làm xe thật bị lật), hoặc "Robot hợp lệ". Mục **Nâng cao: tệp robot (JSON)**
cho lưu và mở robot thành tệp `.json`.

![Xưởng Điện: sơ đồ nối dây và Bảng dây dùng để lắp robot thật](assets/huong-dan/07-xuong-dien.png)

---

## Gợi ý bài tập cho lớp

Mỗi bài đều làm được trong một tiết, không cần robot thật.

1. **So code Cơ bản và Nâng cao.** Mở **Sân thử: góc nhọn**. Chạy **Dò line cơ bản (P)**, rồi **Dò line nâng cao**. Bản nào về đích?
   Bản cơ bản hỏng ở đâu? Đọc code nâng cao, tìm đoạn xử lý góc gấp.
2. **Đổi mức mô phỏng.** Giữ nguyên sân, code và seed. Chạy ở **Mức 0**, **Mức 1**, **Mức 2**. Ghi lại thời gian, lệch vạch trung bình,
   số lần mất vạch. Rồi bật / tắt từng yếu tố trong **Chỉnh từng yếu tố thật** để tìm xem yếu tố nào làm code hỏng.
3. **Một lần chạy chưa đủ.** Ở mức 1, chạy cùng code với 5 seed khác nhau. Bao nhiêu lần về đích? Vì sao nên thử nhiều seed?
4. **Đổi khoảng cách bánh.** Ở Xưởng Cơ khí, đổi **Khoảng cách hai bánh** từ nhỏ sang lớn. Xem bảng số (quay tại chỗ bao nhiêu °/s)
   rồi chạy lại. Xe lắc nhiều hơn hay ít hơn? Chỉnh `KP` cho hợp.
5. **Chỉnh hệ số.** Trong code cơ bản, đổi `BASE` và `KP`. Tốc độ cao hơn có luôn về đích nhanh hơn không?
6. **Pin yếu.** Chọn **Mức 2**, **Pin lúc bắt đầu** 30 %, **Pin hết nhanh hơn** ×1000. Xe chậm dần thế nào? Gắn **Mạch đo pin** ở
   Xưởng, đọc điện áp bằng `analogRead` và viết code bù tốc độ.
7. **Bút dạ và mực đen.** Vẽ một đoạn bằng **Bút dạ**. Mắt người thấy đen, vì sao robot không thấy?
8. **Sân của lớp.** Giáo viên vẽ một sân, đặt **Đích**, **Lưu sân vào máy**, gửi tệp cho cả lớp. Ai về đích nhanh nhất ở mức 2?
9. **Đèn nào làm robot "mù"?** Ở mức 1, đặt một đèn ngay trên đường, 2.000 lux. Đổi **Loại đèn** giữa **Đèn LED** và **Bóng sợi đốt**,
   chạy lại cùng seed. Xem ô **Cảm biến** khi xe đi qua đèn. Vì sao cùng độ sáng mà kết quả khác?

---

## Câu hỏi thường gặp

**Có phải cài gì không?** Không. Mở trang bằng trình duyệt bản mới là dùng được (đã thử trên Chrome và Edge).

**Bài làm có được lưu không?** Có, tự động, trong chính trình duyệt đó trên máy đó. Mở bằng máy khác hoặc trình duyệt khác thì không
thấy. Muốn mang đi hoặc nộp bài: **Lưu sân vào máy** (tab Sân), **Lưu (.json)** trong mục Nâng cao (tab Xưởng), và chép code ra một
tệp `.ino`.

**Bấm Chạy mà xe không đi?** Đọc dòng dưới ô Kết quả. "Sân chưa có đường" thì vẽ đường trước. "Lỗi dịch ở dòng …" thì sang tab Code,
bấm **Kiểm tra code** và sửa dòng đó.

**Bấm Chạy mà ô Kết quả ghi "Chạy thử"?** Sân chưa có đích. Chọn công cụ **Đích** và bấm lên đường ở chỗ muốn về đích.

**Vì sao xe chạy lần này về đích, lần sau lại không?** Có thể bạn đã đổi seed hoặc mức mô phỏng. Cùng seed và cùng mọi thứ thì kết
quả luôn y hệt.

**Code ở đây có nạp được vào Arduino thật không?** Code viết theo đúng cách của Arduino và đúng chân như **Bảng dây**, nên có thể dùng
làm điểm bắt đầu. Nhưng trang chỉ hỗ trợ một phần ngôn ngữ (xem mục Code), và robot thật cần chỉnh lại hệ số vì linh kiện thật khác
nhau. Trong code mẫu, `LINE` là mức mắt báo khi thấy vạch đen: hãy kiểm tra mô-đun mắt của bạn.

**Dùng trên điện thoại được không?** Được, giao diện tự xếp lại cho màn hẹp. Vẽ sân và nối dây trên máy tính thì dễ hơn.

**Camera dùng được chưa?** Chưa, mới là bản thử, và chưa dùng được với Uno.

**Làm sao về lại lúc ban đầu?** Sân: **Sân** → **Về sân mẫu**. Code: **Code mẫu**. Robot: **Bắt đầu từ mẫu** → **Xe 5 mắt**.

---

## Gửi góp ý

Mọi góp ý đều quý: chỗ nào khó hiểu, chỗ nào chạy sai, bài tập nào lớp bạn muốn có.

- Gửi lại cho người đã chia sẻ trang này cho bạn, hoặc
- mở một mục mới ở phần **Issues** của kho mã trên GitHub.

Nếu báo lỗi, gửi kèm giúp: trình duyệt và máy đang dùng, ảnh chụp màn hình, mức mô phỏng và seed (trong **Chi tiết kỹ thuật**), tệp
sân (**Lưu sân vào máy**) và đoạn code. Có đủ những thứ này là chạy lại được y hệt lần của bạn.
