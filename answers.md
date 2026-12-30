# Bài làm S13 Bài 02 — Một yêu cầu hỏng làm cả web tắt

## 1. Tái hiện lỗi trước khi sửa

Chạy máy chủ (`npm run server` / `node server/index.js`) và gửi các yêu cầu dữ liệu sai (sai dạng JSON, để trống, `null`, thiếu trường) vào cả đường đặt lịch (`POST /api/bookings`) và hủy lịch (`PATCH /api/bookings/1/cancel`). Sau mỗi lần gửi, kiểm tra `GET /api/health` và mã thoát tiến trình. Chi tiết log lưu ở `evidence/01-reproduce-before.txt`.

| STT | Đường gọi | Dữ liệu gửi | Máy chủ trả | Còn chạy? |
|---|---|---|---|---|
| 1 | Đặt lịch (`POST /api/bookings`) | `{bad` | Không trả lời (`ECONNRESET`) — `SyntaxError: Expected property name or '}' in JSON at position 1` | Không |
| 2 | Đặt lịch (`POST /api/bookings`) | *(để trống `""`)* | Không trả lời (`ECONNRESET`) — `SyntaxError: Unexpected end of JSON input` | Không |
| 3 | Đặt lịch (`POST /api/bookings`) | `null` | Không trả lời (`ECONNRESET`) — `TypeError: Cannot destructure property 'roomId' of 'body' as it is null.` | Không |
| 4 | Đặt lịch (`POST /api/bookings`) | `{}` *(thiếu trường)* | `400 {"error":"Thông tin chưa hợp lệ"}` | Có |
| 5 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{bad` | Không trả lời (`ECONNRESET`) — `SyntaxError: Expected property name or '}' in JSON at position 1` | Không |
| 6 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `null` | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[1]}` *(chấp nhận dữ liệu sai dạng `null`)* | Có |
| 7 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | *(để trống `""`)* | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[]}` *(mặc định `scope = 'single'`)* | Có |
| 8 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{}` *(thiếu `scope`)* | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[]}` *(mặc định `scope = 'single'`)* | Có |

### Dòng lỗi gốc ghi nhận từ cửa sổ máy chủ

```text
SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)
    at JSON.parse (<anonymous>)
    at Server.<anonymous> (file:///.../ex02/app/server/index.js:110:23)
```

```text
TypeError: Cannot destructure property 'roomId' of 'body' as it is null.
    at Server.<anonymous> (file:///.../ex02/app/server/index.js:112:7)
```

```text
SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)
    at JSON.parse (<anonymous>)
    at Server.<anonymous> (file:///.../ex02/app/server/index.js:201:27)
```

## 2. Nguyên nhân gốc rễ và hướng xử lý

1. **Nguyên nhân**:
   - `POST /api/bookings` gọi trực tiếp `JSON.parse(raw)` không có `try/catch` và giải cấu trúc thẳng `body` mà không kiểm tra `body` có phải object hợp lệ hay không -> gặp `{bad`, `""` ném `SyntaxError`, gặp `null` ném `TypeError`.
   - `PATCH`/`POST /api/bookings/:id/cancel` cũng gọi `JSON.parse(raw)` không có `try/catch` -> gặp `{bad` làm sập máy chủ; gặp `null` thì vẫn thực thi hủy thay vì trả `400`.
   - `createServer(async ...)` không có `try/catch` bao ngoài nên mọi lỗi bất ngờ trong handler đều thành unhandled rejection làm tắt tiến trình Node.
2. **Viết test trượt trước**:
   - Thêm test trong `tests/safety.api.test.js` gửi `{bad`, `""`, `null`, `[]`, `{}` vào `POST /api/bookings`, `PATCH /api/bookings/1/cancel` và `PATCH /api/bookings/1/reschedule`, kiểm tra mã `400`, thông báo tiếng Việt và `GET /api/health` trả `200`.
   - Chạy `npm test` trước khi sửa: test trượt (`fail 6`, máy chủ sập ngay yêu cầu đầu tiên — lưu ở `evidence/02-test-red.txt`).
3. **Sửa mọi đường cùng kiểu lỗi**:
   - Bổ sung hàm dùng chung `readJsonObject(request, {allowEmpty})` trong `server/index.js` kiểm tra cú pháp JSON và đảm bảo kết quả là object (loại trừ `null`, mảng, kiểu nguyên thủy).
   - Áp dụng đồng nhất cho `POST /api/bookings`, `PATCH/POST /api/bookings/:id/cancel` (`allowEmpty: true` giữ nguyên hành vi mặc định `scope = 'single'` khi không gửi body), và `PATCH /api/bookings/:id/reschedule`.
   - Bọc toàn bộ request handler trong `try/catch` để máy chủ không bao giờ bị tắt bởi lỗi chưa bắt.

## 3. Kết quả kiểm tra lại sau khi sửa

Chạy lại `npm test`: **27/27 test đạt** (lưu ở `evidence/03-test-green.txt`).

Gửi lại đúng 8 yêu cầu trong bảng mà **không cần khởi động lại máy chủ lần nào** (lưu ở `evidence/04-verify-after.txt`):

| STT | Đường gọi | Dữ liệu gửi | Máy chủ trả | Còn chạy? |
|---|---|---|---|---|
| 1 | Đặt lịch (`POST /api/bookings`) | `{bad` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có |
| 2 | Đặt lịch (`POST /api/bookings`) | *(để trống `""`)* | `400 {"error":"Dữ liệu không hợp lệ"}` | Có |
| 3 | Đặt lịch (`POST /api/bookings`) | `null` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có |
| 4 | Đặt lịch (`POST /api/bookings`) | `{}` *(thiếu trường)* | `400 {"error":"Thông tin chưa hợp lệ"}` | Có |
| 5 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{bad` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có |
| 6 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `null` | `400 {"error":"Dữ liệu không hợp lệ"}` | Có |
| 7 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | *(để trống `""`)* | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[1]}` | Có |
| 8 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{}` *(thiếu `scope`)* | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[]}` | Có |
