# Bản đồ: các công cụ làm sân

[← Mục lục](README.md)

Sân là bản đồ nhìn từ trên xuống, đơn vị milimét (mm). Sân mẫu rộng 1800 × 1400 mm. Mọi công cụ nằm ở tab **3 · Sân**.

![Hàng công cụ và hàng tuỳ chọn của Vẽ đường](anh/san-thanh-cong-cu.png)

Thanh công cụ có ba hàng:

1. **Công cụ** (mỗi lúc dùng một cái). Ba công cụ làm việc với vạch đứng liền nhau, rồi nhóm **Đặt**:

   | Công cụ | Dùng để |
   |---|---|
   | **Vẽ đường** | vẽ vạch cho robot chạy theo |
   | **Sửa** | dời mọi thứ trên sân (xe, đích, vật cản, đèn) và sửa vạch đã vẽ (kéo tay nắm); bấm một thứ để chọn và chỉnh số của nó |
   | **Tẩy** | xoá một đoạn vạch (hoặc cả vạch), đích, đèn, vật cản (xe xuất phát thì không xoá, chỉ dời) |
   | **Đặt: Xe** | đặt chỗ và hướng xe lúc bắt đầu |
   | **Đặt: Đích** | đặt vạch đích (xe chạm là hoàn thành) |
   | **Đặt: Vật cản** | thêm hộp chắn đường (cho siêu âm), đổi cỡ, xoay |
   | **Đặt: Đèn** | thêm đèn chiếu xuống sân |

   Các nút **Đặt** dùng để **thêm** (và kéo thứ cùng loại). Muốn dời hay xoá bất cứ thứ gì thì chọn **Sửa** hay **Tẩy** trước, rồi
   bấm vào thứ đó.

   Bên phải có **Hoàn tác**, **Làm lại** và menu **Sân**.
2. **Tuỳ chọn** của công cụ đang chọn (đổi theo công cụ).
3. **Bắt điểm**, dùng chung cho mọi công cụ (Tẩy không cần nên hàng này mờ đi).

Dòng chữ ngay trên sân luôn nhắc bước tiếp theo phải làm gì; nút **?** ở cuối dòng mở thêm một dòng (phím tắt, mẹo). Trên điện
thoại, hàng 2 và 3 gập lại sau nút **Tuỳ chọn** để sân hiện ngay trong màn đầu; các công cụ nằm trên một dải kéo ngang (mép nào còn
nút thì mờ dần và có nút **‹** hay **›** để cuộn); nút **Chạy** nằm trên thanh ở đáy màn hình.

**Điện thoại: "Vẽ trên sân".** Ở trang thường, một ngón trên sân là cuộn trang, không vẽ nhầm. Bấm **Vẽ trên sân** (dưới sân): sân
phủ cả màn hình, một ngón vẽ, hai ngón dời và phóng sân; hàng dưới có **Lùi điểm**, **Bắt** (bật/tắt bắt điểm), **Xong nét**. Bấm **✕**
hay nút Quay lại của điện thoại để ra. Trên điện thoại mỗi điểm đặt bằng **chạm, kéo, thả** (nhấc ngón mới có điểm). Bút cảm ứng vẽ
được ngay, không cần vào chế độ này. Chuột trên máy tính không bị khoá.

**Lúc xe đang chạy** thì không sửa được sân: hàng tuỳ chọn mờ đi; bấm một công cụ thì xe tạm dừng trước. Sửa sân sau khi chạy thì ô
Kết quả mờ đi kèm dòng "Sân đã đổi, bấm Chạy để chấm lại".

---

## 1. Vẽ đường

Bấm **Vẽ đường**. Hàng tuỳ chọn hiện ra: dòng trên là **Cách vẽ** (Tay, Thẳng, Nối cong, Cong, Tròn, Lưới; chọn Lưới thì thêm **Ô lưới**), dòng
dưới luôn là dáng vạch: **Kiểu vạch**, **Màu vạch**, **Độ dày vạch kẻ**.

Mỗi vạch là một mảnh riêng. **Ô đỏ** là đầu cuối của một vạch: bắt đầu vẽ ở ô đỏ thì vẽ tiếp vạch đó; bắt đầu ở chỗ khác thì thành
vạch mới.

### Tay

1. Bấm **Cách vẽ: Tay**.
2. Nhấn giữ chuột trên sân và kéo. Vạch đi theo tay.
3. Thả chuột là xong một nét.

![Vẽ tay](anh/ve-tay.png)

### Thẳng (đoạn thẳng, gõ số được)

1. Bấm **Thẳng**.
2. Bấm điểm đầu, rồi bấm từng điểm tiếp theo. Mỗi lần bấm là một đoạn thẳng. Dải tím là đoạn sắp đặt, vẽ theo kiểu vạch đang chọn
   (đứt thì dải đứt; **Bỏ trống** thì là đường gạch xanh mảnh).
3. Muốn chính xác thì **gõ số**: gõ độ dài (mm), bấm **Tab**, gõ góc quay (độ; dương là quay trái, âm là quay phải so với đoạn trước),
   rồi **Enter**. Bong bóng ghi "Dài 300 mm · Quay -90° · số gõ vào".
4. Lỡ bấm sai: **chuột phải**, **Backspace** hoặc nút **Lùi điểm**.
5. Xong vạch: **Enter**, **Esc**, bấm đúp, bấm lại điểm cuối, hoặc nút **Xong nét**. Bấm vào điểm đầu để khép thành vòng kín.
6. **Chỉ dùng bàn phím:** bấm Tab tới sân, bấm **Enter**: vạch bắt đầu ở ô đỏ cuối cùng (hoặc ở xe nếu sân chưa có vạch); gõ độ dài,
   Tab, gõ góc, Enter cho từng đoạn; Esc để xong. Đổi sang công cụ khác giữa chừng thì vạch đang vẽ được giữ, có dòng nhắc.

![Thẳng: đang gõ 300 mm, quay -90°](anh/ve-thang-go-so.png)

### Nối cong (cung tròn nối tiếp)

1. Bấm **Nối cong**.
2. Bấm vào **ô đỏ** ở cuối một vạch có sẵn.
3. Bấm điểm cuối của cung. Cung tự nối tiếp, không gãy góc. Bong bóng ghi bán kính **R**.
4. Bấm tiếp để nối thêm cung, hoặc **Enter** / **Esc** để xong.

![Nối cong từ cuối một đoạn thẳng, R 300 mm](anh/ve-noi-cong.png)

### Cong (đường cong)

1. Bấm **Cong**.
2. Bấm điểm đầu.
3. Bấm **điểm uốn**: đường cong bị kéo về phía điểm này.
4. Bấm **điểm cuối**.

![Cong: đã bấm điểm đầu, đang chọn điểm uốn](anh/ve-cong.png)

### Tròn (vòng tròn)

1. Bấm **Tròn**.
2. Bấm **tâm**.
3. Rê ra ngoài, bấm để chốt **bán kính**.

![Tròn: đang chọn bán kính](anh/ve-tron.png)

### Lưới (bàn cờ)

Vạch kẻ ô như sân thi RoboCup Junior (ô 300 mm). Chọn **Lưới** thì hàng tuỳ chọn hiện **Ô lưới**: hai ô **Dài** và **Rộng** (mm, gõ
từng 1 mm, mặc định 200 × 200) và giữa chúng là nút **ổ khoá**:

- **ổ khoá đóng** (mặc định, tô xanh): Rộng luôn bằng Dài, gõ một số là ô vuông;
- **ổ khoá mở**: Dài và Rộng nhập riêng, ô chữ nhật.

**Dài** là cạnh ô theo hướng bấm thứ hai, **Rộng** là cạnh ô theo hướng bấm thứ ba.

1. Bấm **Lưới**, gõ cỡ ô.
2. Bấm **một góc** của lưới.
3. Bấm để chốt **chiều dài và hướng**.
4. Bấm để chốt **chiều rộng**. Bong bóng ghi số ô và cỡ, ví dụ "2 × 1 ô 300 × 300 mm · cả lưới 600 × 300 mm".

![Lưới: đã chốt chiều dài, đang chọn chiều rộng](anh/ve-luoi.png)

### Sửa (công cụ riêng trên hàng 1)

**Sửa** dùng cho mọi thứ trên sân: vạch, xe, đích, vật cản, đèn.

1. Bấm **Sửa**. Mọi vạch hiện **tay nắm** màu tím (trên điện thoại: chạm một vạch trước, chỉ vạch đó hiện tay nắm).
2. Kéo tay nắm:
   - **ô vuông**: dời một điểm (các đoạn hai bên đi theo);
   - **chấm tròn** trên cung hay vòng tròn: đổi độ cong, đổi bán kính;
   - **hình thoi**: chỉnh đường cong; ở lưới có hai hình thoi, một đổi **dài** của ô, một đổi **rộng** của ô.
3. **Bấm lên một đoạn** (không phải tay nắm) để chọn nó: đoạn có viền xanh, hàng tuỳ chọn hiện **Kiểu**, **Màu**, **Độ dày vạch kẻ** của đoạn
   đó và nút **Xoá đoạn này**. Ví dụ muốn bỏ một khe: chọn đoạn khe, đổi **Kiểu** sang **Liền**.
4. **Kéo xe, đích, vật cản hay đèn** để dời nó. Bấm vào nó để chọn: hàng tuỳ chọn hiện số của nó (vị trí và hướng xe, bề ngang và
   góc đích, độ sáng đèn, nút xoá), y như khi chọn nút của nó. Xe đang chọn có chấm tròn trước mũi để xoay; vật cản đang chọn có tay
   nắm đổi cỡ, xoay. Phím mũi tên dời thứ đang chọn 10 mm.
5. Khi tay nắm của vạch nằm đè lên một vật (ví dụ điểm đầu vạch ngay dưới xe), **tay nắm của vạch được ưu tiên**; bấm vào thân vật ở chỗ
   khác để chọn vật.
6. Mỗi lần kéo hay đổi là một bước hoàn tác.

![Sửa: tay nắm trên đoạn thẳng, cung, đường cong, lưới, vòng tròn](anh/ve-sua.png)

![Sửa: bấm vào xe để chọn, hàng tuỳ chọn hiện vị trí và hướng xe](anh/sua-chon-xe.png)

Chưa làm được: dời cả một vạch một lần (mới dời từng điểm), xoay lưới.

### Kiểu vạch, màu vạch, độ dày vạch kẻ

- **Kiểu vạch**: **Liền**, **Đứt** (40 mm vạch, 30 mm trống), **Bỏ trống** (đoạn không có vạch, để làm khe: xe phải tự đi qua).
- **Màu vạch**: **Mực đen** (mắt robot thấy rõ), **Bút dạ** (mắt người thấy đen, nhưng mắt hồng ngoại của robot gần như không thấy),
  **Mực trắng** (cho nền đen).
- **Độ dày vạch kẻ**: bấm nút có hình nét vạch, chọn trong danh sách các nét vẽ sẵn từ mảnh tới dày (10, 15, 19, 20, 25, 30, 40 mm; 19 mm là
  bề rộng băng keo điện), như danh sách độ dày nét của Word / PowerPoint. Mặc định 20 mm.

Màu vạch tự theo màu nền mỗi khi sân đổi (nền trắng: mực đen; nền đen: mực trắng). Chọn màu gần màu nền thì có dòng nhắc "mắt dò khó
thấy". Muốn xoá sạch sân: menu **Sân** → **Sân trống**.

Chọn trước khi vẽ: lựa chọn áp cho vạch mới.

### Bắt điểm

Hàng **Bắt điểm** (hàng 3) có bốn nút bật / tắt (bật là tô xanh), dùng cho mọi công cụ. Bắt điểm giúp vạch nối khít, thẳng hàng, số
đo tròn. Nút **?** cuối hàng mở một đoạn giải thích ngắn (dùng được cả trên điện thoại). Mỗi kiểu có dấu hiệu riêng trên sân lúc nó
tác dụng:

- **Đầu mút**: dính vào đầu và cuối các vạch đã vẽ. Con trỏ tới gần đầu một vạch thì đầu đó hiện **ô vuông màu cam** (sẽ nối vào
  đây), bong bóng ghi "đầu mút".
- **Góc 15°**: hướng tròn từng 15° so với đoạn trước. Khi góc được bắt, sân hiện **tia nét đứt** mờ theo hướng đó.
- **Độ dài**: độ dài tròn theo bước gõ ở ô ngay bên cạnh (mm, số nguyên từ 1; mặc định 100 mm; trình duyệt nhớ số đã gõ). Nút mặc
  định tắt; tắt thì ô số mờ đi. Bong bóng ghi "bắt 100 mm" (theo số đã đặt). Phím mũi tên vẫn dời 10 mm (Shift: 1 mm), không theo bước này.
- **Ô**: dính vào lưới bắt điểm. Khi nút bật, lưới **hiện mờ phía sau** sân lúc đang làm sân (mọi công cụ), cứ 5 ô một vạch đậm
  hơn; thu nhỏ đến mức ô quá dày thì chỉ còn vạch đậm. Lưới ẩn khi xe đang chạy và không bao giờ nằm trong tệp sân. Cỡ ô 10 / 20 / 50 /
  100 mm chọn ở ô ngay bên cạnh (đọc liền là "Ô 10 mm"). Lưới này khác công cụ vẽ **Lưới** (vẽ vạch thật lên sân cho robot chạy).

![Lưới bắt điểm hiện mờ khi nút Ô bật](anh/bat-diem-luoi-mo.png)

**Shift chỉ có một nghĩa, ở mọi công cụ:** giữ **Shift** khi bấm hoặc kéo là **tự do, không bắt điểm** (không dính đầu mút, góc, ô;
xoay xe, đích, vật cản cũng không theo nấc 15°). Với bàn phím cũng vậy: mũi tên dời 10 mm, thêm Shift thì dời 1 mm; Q / E xoay 15°,
thêm Shift thì xoay 1°.

**Chuột phải** trên sân không mở menu của trình duyệt (ở mọi công cụ). Khi đang vẽ bằng cách bấm từng điểm (Thẳng, Nối cong, Cong,
Tròn, Lưới), chuột phải bỏ điểm vừa đặt.

### Cua gắt

Khi vẽ cung, đường cong hay vòng tròn, đoạn có bán kính dưới 100 mm được tô **cam** (cua gắt), dưới 75 mm tô cam đậm (gắt hơn mức
tối thiểu của luật thi RobotChallenge). Trang không cấm, chỉ nhắc.

---

## 2. Xe xuất phát

1. Bấm **Xe** (trong nhóm **Đặt**).
2. Kéo thân xe để dời. Kéo **chấm tròn ở mũi xe** để xoay (mỗi nấc 15°; giữ Shift: tự do, không bắt).
3. Hoặc gõ số vào **Vị trí x**, **y** (mm) và **Hướng** (°), hay bấm **Xoay trái 15°** / **Xoay phải 15°**.

Bàn phím: mũi tên dời 10 mm, **Q** / **E** xoay 15°; thêm **Shift** thì dời 1 mm, xoay 1°.

![Xe xuất phát: ô Vị trí, Hướng, nút xoay](anh/xe-xuat-phat.png)

## 3. Đích

Xe chạy tới khi **bất kỳ phần nào của thân xe chạm vạch đích**. Mỗi sân có một đích.

1. Bấm **Đích**.
2. Bấm lên đường ở chỗ muốn về đích. Vạch đích ca-rô tự nằm cắt ngang đường.
3. Kéo để dời. Có **Xoay trái / phải 15°**, ô **Bề ngang vạch** (mm) và nút **Xoá đích**.

![Đích: hàng tuỳ chọn và vạch ca-rô trên sân](anh/dich.png)

**Sân chưa có đích** thì xe vẫn chạy để thử code, nhưng ô Kết quả ghi **Chạy thử**, không tính hoàn thành. Dưới nút Chạy có dòng
nhắc màu vàng.

## 4. Vật cản

1. Bấm **Vật cản**.
2. Nhấn giữ ở chỗ trống và kéo để vẽ một hộp.
3. Bấm vào hộp để chọn, kéo để dời.
4. **Đổi cỡ, xoay**: rê chuột gần hộp, tay nắm hiện ra. Kéo **ô vuông** ở góc hoặc **hình thoi** giữa cạnh để đổi cỡ (cạnh đối diện
   đứng yên, cỡ bắt theo ô ẩn). Kéo **chấm tròn** phía trên hộp để xoay (mỗi nấc 15°; giữ Shift: tự do, không bắt).
5. Xoá: dấu **×** cạnh hộp, phím **Delete**, nút **Xoá vật cản này**, hoặc Tẩy. Dời, đổi cỡ, xoay cũng làm được bằng **Sửa**.

Robot có cảm biến siêu âm sẽ "thấy" vật cản.

![Vật cản vừa vẽ](anh/vat-can.png)

## 5. Đèn

1. Bấm **Đèn**.
2. Bấm chỗ trống để thêm đèn, hoặc bấm vào đèn có sẵn để chọn.
3. Chọn **Loại đèn** (Đèn LED, Đèn huỳnh quang, Bóng sợi đốt, Đèn halogen, Nắng chiếu qua cửa sổ) và **Độ sáng trên sàn** (lux).

Dòng bên cạnh cho biết mắt dò nhận thêm bao nhiêu hồng ngoại. Cùng số lux, bóng sợi đốt và halogen làm robot nhiễu nhiều; đèn LED gần
như không. Con số này là giả định, chưa đo trên linh kiện thật.

![Đèn đang chọn: Loại đèn, Độ sáng trên sàn](anh/den.png)

## 6. Tẩy

1. Bấm **Tẩy**.
2. Rê chuột lên vạch hay vật: phần sắp xoá **sáng đỏ**. (Trên điện thoại: chạm thì sáng đỏ, nhấc ngón mới xoá; nhấc ra ngoài sân là thôi.)
3. Bấm để xoá **một đoạn** (một cạnh thẳng, một cung, một đường cong, một nét tay). Xoá đoạn ở giữa thì vạch tách đôi.
4. Hàng tuỳ chọn có hai nút **Xoá một đoạn** / **Xoá cả vạch**. Chọn **Xoá cả vạch** để xoá cả vạch;
   **Xoá một đoạn** để xoá một đoạn. Giữ Shift ở Tẩy không làm gì khác (Shift chỉ có nghĩa "tự do, không bắt điểm").
   Lưới và vòng tròn luôn xoá cả cái.

Tẩy cũng xoá đích, đèn, vật cản. **Xe xuất phát không xoá được** (sân nào cũng cần xe): bấm vào xe thì có dòng nhắc, muốn dời xe
thì dùng **Sửa** hay **Xe**. Mỗi lần xoá là một bước hoàn tác.

![Tẩy: đoạn thẳng đứng sáng đỏ trước khi xoá](anh/tay-xoa.png)

---

## Hoàn tác, phóng to, nền đen

- **Hoàn tác** (Ctrl+Z) và **Làm lại** (Ctrl+Y): mọi thay đổi trên sân đều quay lại được. Sau bước lớn (sân trống, mở sân khác) có
  dòng nhắc dưới sân kèm nút **Hoàn tác**.
- **Sân trống** (menu **Sân**): xoá mọi vạch, đích, vật cản, đèn; giữ xe và cỡ sân. Hoàn tác được.
- **Cỡ sân…** (menu **Sân**): đặt bề rộng và bề dài sân (600 đến 5000 mm), ví dụ 2400 × 1200 cho đúng tấm bạt ở trường. Hoàn tác được.
- Khi kéo tay nắm (Sửa, vật cản) có **bong bóng số đo**: toạ độ điểm và độ dài đoạn, bán kính cung, cỡ và góc vật cản.
- **Phóng to / thu nhỏ**: nút kính lúp ở góc trên bên phải sân, hoặc Ctrl + lăn chuột. **Vừa màn hình** để thấy cả sân. Khi đang phóng
  to: giữ **Space** rồi kéo, hoặc kéo bằng chuột giữa, để dời sân. Trên điện thoại: hai ngón để dời và phóng.

  ![Sân phóng to](anh/phong-to.png)

- **Nền đen, vạch trắng**: menu **Sân** → **Nền đen, vạch trắng**. Mọi vạch đen đổi thành mực trắng. Mắt robot khi đó thấy vạch
  **sáng** hơn nền, nên **code phải đổi theo** (trong code mẫu: đổi `#define LINE HIGH` thành `#define LINE LOW`). Đổi lại:
  **Nền trắng, vạch đen**.

  ![Nền đen, vạch trắng](anh/nen-den.png)

Trên điện thoại: bấm là chạm. Vẽ chính xác trên máy tính thì dễ hơn.

## Đọc tiếp

[Lưu sân](ban-do-luu.md) · [Dùng sân cũ](ban-do-dung-ban-do-cu.md) · [Tải sân có sẵn lên](ban-do-tai-len.md) · [Mô phỏng và kết quả](muc-mo-phong.md)
