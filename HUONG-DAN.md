# Cách cập nhật

Mỗi thư mục giữ đúng đường dẫn như trong kho. Chép **phần bên trong** từng thư mục vào thư mục gốc của dự án và chọn ghi đè.
Cần chép đủ cả 4 thư mục vì chúng dùng lẫn nhau.

| Thư mục | Nội dung | File |
|---|---|---|
| ky-nang | Luật chơi, giai đoạn biện minh, giả lập kiểm tra | server/src/game.js, server/src/index.js, server/test/sim.js |
| hoat-canh | Cảnh làng, nhân vật, nút CHỌN trên đầu, hoạt ảnh kỹ năng, màu người chơi | client/src/Village.jsx, Character.jsx, poses.js, colors.jsx |
| giao-dien | Bảng trái, thanh nổi, màn "Được chọn", sảnh chờ, kiểu dáng | client/src/Hud.jsx, Lobby.jsx, main.jsx, styles.css |
| am-thanh | Âm thanh rùng rợn khi bị chọn | client/src/sound.js |

Sau khi chép: đẩy lên GitHub, rồi triển khai lại cả server (Render) và client (Vercel).
