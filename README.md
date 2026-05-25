# Football Guess Arena

Web game **nhìn hình đoán tên** theo chủ đề bóng đá. Người chơi nhập tên để vào sân, xem hình, bấm chữ cái để ghép đáp án. Trả lời đúng sẽ có hiệu ứng **GOOOAL**, confetti và câu khen; trả lời sai sẽ phát âm thanh cảnh báo `wrong.mp3`.

## Tính năng chính

- Giao diện bóng đá: sân cỏ, đèn sân vận động, scoreboard, thẻ trận đấu, hiệu ứng bóng bay.
- Trang chơi game tại `/`.
- Trang quản trị tại `/admin`.
- Admin thêm câu hỏi mới không giới hạn bằng ảnh + câu hỏi + đáp án + gợi ý.
- Người chơi điền đáp án bằng cách bấm chữ cái hoặc dùng bàn phím; chữ đã chọn sẽ biến mất khỏi bảng chữ và hiện lại khi xóa khỏi ô đáp án.
- Có ô đáp án theo đúng số ký tự, có khoảng trắng giữa các từ.
- Đúng đáp án: chuyển câu tiếp theo, phát hiệu ứng goal và confetti.
- Sai đáp án: phát âm thanh cảnh báo, màn hình báo sai khoảng 1.5 giây rồi tự trở lại bình thường và lưu số lần sai.
- Bỏ qua câu hỏi: lưu đáp án đúng vào lịch sử admin.
- Toàn bộ kết quả người chơi được lưu ở admin: tên, số đúng, sai, bỏ qua, lịch sử trả lời.
- Dữ liệu lưu bằng JSON để dễ xem và chỉnh sửa.

## Cấu trúc thư mục

```txt
football-guess-arena/
├─ server.js
├─ package.json
├─ data/
│  ├─ questions.json
│  └─ results.json
└─ public/
   ├─ index.html
   ├─ admin.html
   ├─ css/style.css
   ├─ js/game.js
   ├─ js/admin.js
   ├─ sample/
   ├─ sounds/wrong.mp3
   └─ uploads/
```

## Chạy project

```bash
npm install
npm start
```

Mở game:

```txt
http://localhost:3000
```

Mở admin:

```txt
http://localhost:3000/admin
```

## Dữ liệu

- Câu hỏi: `data/questions.json`
- Kết quả người chơi: `data/results.json`
- Ảnh admin upload: `public/uploads/`



## Mobile upgrade

Bản này đã tối ưu cho điện thoại: header điểm số sticky, nút chữ lớn dễ bấm, ảnh/câu hỏi tự co theo màn hình, trang admin chuyển danh sách câu hỏi sang dạng card trên màn hình nhỏ.


## Câu hỏi mẫu

Bản này có sẵn 20 câu hỏi bóng đá để demo. Admin có thể thêm thêm không giới hạn ở `/admin`; số lượng thực tế chỉ phụ thuộc dung lượng máy/chỗ lưu file.


## Bản fix skip

- Khi người chơi bấm **Bỏ qua**, game chỉ chuyển sang câu tiếp theo và **không hiện đáp án** trên màn hình người chơi.
- Đáp án đúng vẫn được lưu trong dữ liệu kết quả để admin có thể kiểm tra nếu cần.

## Bản fix audio + mobile 2026

- Fix lỗi âm thanh sai lúc bấm **Sút đáp án** bị chậm hoặc lúc phát lúc không bằng cơ chế unlock audio ngay từ lần chạm đầu tiên, preload `wrong.mp3`, WebAudio buffer fallback và clone audio dự phòng.
- Thêm âm thanh đúng đáp án dạng WebAudio beep ngắn, không cần thêm file mp3 mới.
- Tối ưu điện thoại bằng biến viewport động `--app-vh`, xử lý `visualViewport`, `orientationchange`, `pageshow`, `visibilitychange` để tránh lỗi vào trang bị trắng/không hiện cho tới khi quay ngang rồi quay lại.
- Khi chuyển màn/câu hỏi sẽ tự ép reflow nhẹ và cuộn lên đầu để layout mobile ổn định hơn.
- Fix lỗi có thể bấm check nhiều lần trong lúc đang chuyển câu đúng.
- Thêm thanh công cụ nhanh trong trận: bật/tắt âm thanh, xáo chữ, lùi 1 chữ, hiển thị combo và trạng thái audio/thiết bị.
- Thêm rung nhẹ trên điện thoại khi chọn chữ/sai/đúng nếu trình duyệt hỗ trợ.
- Sửa link phòng admin về đúng `/admin`.
- Cập nhật `engines` trong `package.json` sang dạng `>=` để deploy ít bị cảnh báo version hơn.
