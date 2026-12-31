# Ma Sói Online 3D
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

## Giả lập kiểm tra luật
`node server/test/sim.js 1000` chạy các kịch bản cố định và 1000 ván ngẫu nhiên.
Chạy lại một ván lỗi: `node server/test/sim.js 1 <seed>`.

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

Biến môi trường: `FIREBASE_PROJECT_ID`, `MIN_PLAYERS` (mặc định 8), `CLIENT_URL` (điền sau bước 2). Không cần đặt `PORT`.

### 2. Frontend trên Vercel
| Mục | Giá trị |
|---|---|
| Root Directory | `client` |
| Include source files outside of the Root Directory | bật |
| Framework Preset | Vite |

Biến môi trường: `VITE_SERVER_URL=https://<ten-service>.onrender.com` và 4 biến `VITE_FIREBASE_*`.
Biến `VITE_*` được ghi vào code lúc build, nên đổi giá trị xong phải Redeploy.

### 3. Sau khi có domain Vercel
- Render: đặt `CLIENT_URL=https://<du-an>.vercel.app`.
- Firebase Console > Authentication > Settings > Authorized domains > Add domain: `<du-an>.vercel.app` (không có `https://`).

## Lưu ý
- Trạng thái phòng nằm trong bộ nhớ: chỉ chạy 1 instance, khởi động lại là mất phòng.
- Render gói Free ngủ sau 15 phút không có lưu lượng, lần vào sau chờ khoảng 1 phút.
