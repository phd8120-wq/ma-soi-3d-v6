# LÀNG SÓI
Cần Node.js 20+.

```
ma-soi-3d/
  shared/roles.js        lá bài, điểm cân bằng (client và server dùng chung)
  server/src/index.js    xác thực, phòng, cấu hình
  server/src/game.js     chia vai, pha ngày/đêm, bỏ phiếu
  client/src/main.jsx    màn hình chính và giao diện trong ván
  client/src/Lobby.jsx   sảnh chờ
  client/src/Village.jsx cảnh 3D và nhân vật
  client/src/socket.js, firebase.js
```

## Chạy thử
1. `cd server && npm install && cp .env.example .env && npm run dev`
2. Terminal khác: `cd client && npm install && cp .env.example .env && npm run dev`
3. Mở http://localhost:5173 trên 4 tab (mỗi tab là một khách).

## Kiểm thử luật và tải 30 người
Trong thư mục `server`:
```bash
npm install
npm test
```
Lệnh này chạy 200 ván kiểm thử luật và kiểm thử tích hợp 30 kết nối Socket.IO, chuyển chủ phòng, reconnect và khôi phục sau restart. Chạy kiểm thử chuyên sâu 1000 ván bằng `npm run test:long`; chạy lại một seed cụ thể bằng `node test/sim.js 1 <seed>`.

## Khôi phục phòng sau mất kết nối / restart
Server giữ nguyên ghế và vai của người chơi trong 10 phút sau khi tất cả ngắt kết nối. Client ghi mã phòng vào localStorage và tự tham gia lại bằng cùng định danh phiên; người chơi đăng nhập Google được chờ Firebase khôi phục phiên trước khi reconnect.

Snapshot phòng được ghi nguyên tử ra file JSON. Mặc định là `server/data/rooms.json` (cấu hình bằng `ROOM_STORE_PATH`). Khi triển khai, bắt buộc trỏ biến này vào ổ đĩa/volume bền vững của nền tảng, ví dụ `/var/data/rooms.json`. Nếu dùng filesystem tạm thời của container, snapshot sẽ mất khi nền tảng thay container.

**Giới hạn triển khai:** phiên bản này vẫn chạy một instance server và giữ trạng thái đang hoạt động trong RAM, đồng thời snapshot ra đĩa để khôi phục sau restart. Không chạy nhiều instance backend đồng thời nếu chưa bổ sung shared store/Redis và Socket.IO Redis adapter. Chat lịch sử không được lưu vào snapshot.

## Đăng nhập Google (tùy chọn)
Tạo dự án Firebase, bật Authentication > Google, điền `client/.env` và `FIREBASE_PROJECT_ID` trong `server/.env`.

## Triển khai
Đẩy cả thư mục gốc lên GitHub (`.gitignore` đã loại `node_modules` và `.env`).

### 1. Backend trên Render (New > Web Service)
| Mục | Giá trị |
|---|---|
| Root Directory | để trống (server cần `shared/`) |
| Build Command | `cd server && npm install` |
| Start Command | `node server/src/index.js` |
| Health Check Path | `/health` |
| Region | Chọn Singapore (phù hợp điểm xuất phát Việt Nam/Đông Á; độ trễ thực tế tùy ISP) |
| Persistent Disk | Mount tại `/var/data`; đặt `ROOM_STORE_PATH=/var/data/rooms.json` |

Biến môi trường: `FIREBASE_PROJECT_ID`, `MIN_PLAYERS` (mặc định 8), `CLIENT_URL` (điền sau bước 2), `ROOM_STORE_PATH` (phải trỏ vào Persistent Disk). Không cần đặt `PORT`.

### 2. Frontend trên Vercel
| Mục | Giá trị |
|---|---|
| Root Directory | `client` |
| Include source files outside of the Root Directory | bật |
| Framework Preset | Vite |

Biến môi trường: `VITE_SERVER_URL=https://<ten-service>.onrender.com` và 4 biến `VITE_FIREBASE_*`.
Biến `VITE_*` được ghi vào code lúc build, nên đổi giá trị xong phải Redeploy.

### Kết nối người chơi quốc tế
Frontend được phát qua Vercel; backend Socket.IO chấp nhận WebSocket và polling fallback. Để người chơi tại Việt Nam, Trung Quốc, Hàn Quốc, Nhật Bản tham gia, hãy dùng cùng URL frontend và cấu hình `CLIENT_URL` gồm domain Vercel (nhiều domain cách nhau bằng dấu phẩy). Không có giới hạn quốc gia ở tầng game; chất lượng ping phụ thuộc ISP, định tuyến quốc tế và vị trí backend. Một backend Singapore là điểm đặt ban đầu hợp lý cho khu vực này, nhưng chưa phải mạng đa vùng/geo-routing.

### 3. Sau khi có domain Vercel
- Render: đặt `CLIENT_URL=https://<du-an>.vercel.app`.
- Firebase Console > Authentication > Settings > Authorized domains > Add domain: `<du-an>.vercel.app` (không có `https://`).

## Lưu ý
- Snapshot phòng được giữ trên Persistent Disk và khôi phục sau restart; người chơi cần dùng cùng trình duyệt/định danh khách hoặc cùng tài khoản Google để vào lại trong thời gian giữ phòng 10 phút.
- Dùng một tab game trên mỗi hồ sơ trình duyệt đối với khách; nhiều tab cùng localStorage sẽ dùng chung một định danh và thay thế socket của nhau.
- Backend hiện vẫn là single-instance; không scale ngang trước khi chuyển room state sang Redis/database dùng chung và bật Socket.IO Redis adapter.
- Render gói Free có thể ngủ sau 15 phút không có lưu lượng; lần vào sau có thể phải chờ dịch vụ khởi động lại. Hãy kiểm tra gói hosting có hỗ trợ Persistent Disk.
