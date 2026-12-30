# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | Máy chủ `ex02/app` bị sập khi nhận dữ liệu hỏng ở đặt lịch và hủy lịch với lỗi `SyntaxError: Expected property name or '}' in JSON at position 1` (tại `server/index.js:110` và `server/index.js:201`) và `TypeError: Cannot destructure property 'roomId' of 'body' as it is null` (tại `server/index.js:112`). Hãy viết test trượt trước trong `tests/safety.api.test.js` cho các trường hợp `{bad`, rỗng, `null`, `[]`, `{}` trên các đường đặt lịch, hủy lịch, đổi giờ và kiểm tra `/api/health` còn sống. | Đã thêm test trong `tests/safety.api.test.js` kiểm tra 9 yêu cầu dữ liệu sai và `/api/health`. | Chạy `npm test` (lưu `evidence/02-test-red.txt`), xác nhận test trượt đúng như mong đợi vì máy chủ sập ngay yêu cầu `{bad`. |
| 2 | Dựa trên test đang trượt, hãy sửa mọi đường đọc JSON trong `server/index.js` bằng một hàm `readJsonObject` dùng chung để dữ liệu sai dạng trả `400` kèm lời báo tiếng Việt và bọc `try/catch` ở handler để máy chủ không bao giờ tắt. Không sửa logic nghiệp vụ khác. | Đã thêm `readJsonObject`, áp dụng cho `POST /api/bookings`, `PATCH/POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule` và bọc `try/catch` quanh `createServer`. | Chạy `npm test` (27/27 pass, `evidence/03-test-green.txt`), gửi lại đủ 8 trường hợp trên server thật (`evidence/04-verify-after.txt`), kiểm `git diff --stat` (`evidence/05-git-diff-stat.txt`). |

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Nếu chỉ bọc `try/catch` cho `JSON.parse` như đề bài ban đầu gợi ý từ dòng lỗi `SyntaxError` thì vẫn sót hai ca nguy hiểm: `POST /api/bookings` nhận `null` sẽ ném `TypeError` khi destructure (vẫn sập server), và `PATCH /api/bookings/:id/cancel` nhận `null` sẽ bỏ qua kiểm tra rồi hủy luôn lịch đặt (`200`) thay vì báo `400`.
- Phát hiện bằng cách nào: Tự chạy bảng thử đủ 4 dạng dữ liệu sai (`{bad`, `""`, `null`, `{}`) trên cả hai đường đặt lịch và hủy lịch (`evidence/01-reproduce-before.txt`) trước khi sửa.
- Đã xử lý và kiểm lại ra sao: Yêu cầu kiểm tra chặt kiểu object (`!parsed || typeof parsed !== 'object' || Array.isArray(parsed)`) trong `readJsonObject` và bổ sung test cho `null` và `[]` ở cả đặt lịch, hủy lịch và đổi giờ; chạy lại `npm test` (27/27 pass) và chạy lại toàn bộ 8 yêu cầu trên server thật đều trả `400` đúng quy tắc và máy chủ không bị tắt.
