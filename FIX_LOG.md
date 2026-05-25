# FIX LOG - Football Guess Arena

## Đã fix

1. **Âm thanh sai bị delay / lúc có lúc không**
   - Unlock audio sau tương tác đầu tiên của người dùng.
   - Preload `wrong.mp3` bằng cả thẻ audio và WebAudio buffer.
   - Khi sai ưu tiên phát bằng WebAudio để giảm delay, fallback sang cloned audio nếu cần.
   - Thêm âm thanh đúng bằng WebAudio, không cần thêm file.

2. **Mobile vào trang bị trắng / phải xoay ngang rồi xoay lại mới hiện**
   - Thêm biến viewport động `--app-vh`.
   - Lắng nghe `visualViewport`, `resize`, `orientationchange`, `pageshow`, `visibilitychange`.
   - Ép reflow nhẹ sau khi đổi màn/câu hỏi/tải ảnh.
   - Bổ sung safe-area cho điện thoại tai thỏ/thanh điều hướng.

3. **Chống bấm check lặp**
   - Khi đang kiểm tra/chuyển câu thì khóa nút rõ ràng.
   - Không còn tình trạng đúng rồi vẫn bấm check thêm trong lúc đợi sang câu mới.

4. **Nâng cấp chức năng**
   - Nút bật/tắt âm thanh.
   - Nút xáo chữ.
   - Nút lùi 1 chữ cho mobile.
   - Hiển thị combo/streak.
   - Trạng thái audio/thiết bị.
   - Rung nhẹ khi thao tác trên mobile nếu trình duyệt hỗ trợ.

5. **UI nâng cấp**
   - Thêm quick tools dạng chip.
   - Tối ưu layout mobile nhỏ.
   - Thêm hiệu ứng combo/on-fire và goal flash nhẹ.
   - Sửa link `/admin`.

## Chạy

```bash
npm install
npm start
```

Mở game: `http://localhost:3000`

Mở admin: `http://localhost:3000/admin`
