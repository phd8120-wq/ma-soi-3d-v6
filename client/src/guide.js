export const TEAMS = { dan: 'Phe Dân Làng', soi: 'Phe Ma Sói', rieng: 'Phe thứ ba' };
export const GOAL = { dan: 'Loại hết Ma Sói.', soi: 'Phe Sói đông bằng phần còn lại, khi phe thứ ba đã chết hết.', chan_doi: 'Bị dân làng treo cổ.', thoi_sao: 'Mọi người còn sống đều bị thôi miên.', giao_chu: 'Mọi người còn sống đều theo giáo phái.', nhan_ban: 'Theo phe của vai được kế thừa.', soi_don: 'Là kẻ phe Sói duy nhất còn lại khi Sói thắng.' };
// [icon, chức năng, mẹo] — khớp với luật trong server/src/game.js
export const GUIDE = {
  dan_lang: ['🧑‍🌾', 'Không có chức năng đêm. Ban ngày thảo luận và bỏ phiếu.', 'Để ý ai đổi phiếu hoặc bênh nhau.'],
  tien_tri: ['🔮', 'Mỗi đêm soi 1 người có phải Sói không. Sói Trùm hiện là không phải.', 'Đừng lộ vai quá sớm.'],
  tien_tri_tap_su: ['🔭', 'Thành Tiên Tri từ đêm sau khi Tiên Tri chết.', 'Sống kín đáo để còn kế nhiệm.'],
  bao_ve: ['🛡️', 'Mỗi đêm che 1 người khỏi Sói cắn, không trùng người đêm trước. Không chặn thuốc độc.', 'Ưu tiên người đã lộ vai quan trọng.'],
  phu_thuy: ['🧪', 'Một bình cứu và một bình độc, mỗi bình dùng 1 lần cả ván.', 'Giữ độc đến khi đủ chắc.'],
  tho_san: ['🏹', 'Khi chết được bắn kéo theo 1 người.', 'Ghi nhớ nghi phạm số một.'],
  cupid: ['💘', 'Đêm đầu ghép đôi 2 người, một người chết thì người kia chết theo. Cặp khác phe thắng riêng nếu chỉ còn hai người.', 'Cân nhắc trước khi tự ghép mình.'],
  gia_lang: ['👴', 'Sống sót lần đầu bị Sói cắn. Nếu bị treo cổ, phe Dân mất chức năng.', 'Lộ vai nếu sắp bị treo.'],
  phap_su_cam: ['🤐', 'Mỗi đêm khóa chat 1 người trong ngày kế tiếp.', 'Khóa người dẫn dắt đáng ngờ.'],
  tham_tu: ['🕵️', 'Mỗi đêm xem trong 1 người và 2 người cạnh họ có Sói không.', 'So nhiều lượt để khoanh vùng.'],
  gay_roi: ['🔔', 'Một lần mỗi ván, rung chuông để hôm sau treo cổ 2 người.', 'Dùng khi có nhiều nghi phạm.'],
  ba_dong: ['👻', 'Mỗi đêm xem 1 người đã chết có phải Sói và chat với hồn ma.', 'Chuyển lời hồn ma khéo léo.'],
  hoang_tu: ['🤴', 'Lần đầu bị treo cổ thì lộ vai và sống.', 'Mạnh dạn tranh luận.'],
  ngo: ['🤪', 'Buộc phải bầu (không bầu thì chọn ngẫu nhiên), không tự bầu mình, luôn biểu quyết treo người khác.', 'Chọn sớm kẻo phiếu rơi bừa.'],
  thi_truong: ['🏅', 'Vai công khai, phiếu tính gấp đôi.', 'Nghe đủ rồi mới bỏ phiếu.'],
  soi_nguyen: ['🌘', 'Bị Sói cắn thì không chết mà hóa Sói vào đêm sau.', 'Trước khi hóa sói, chơi hết mình cho Dân.'],
  soi: ['🐺', 'Mỗi đêm cùng bầy chọn người để cắn.', 'Đừng bênh đồng bọn quá lộ.'],
  soi_trum: ['👑', 'Tiên Tri soi ra người tốt. Một lần mỗi ván bầy được cắn thêm 1 người.', 'Tự tin đóng vai dân.'],
  soi_con: ['🐾', 'Nếu chết, đêm kế tiếp bầy cắn thêm 1 người.', 'Chịu làm mồi nhử đúng lúc.'],
  soi_don: ['🌑', 'Đi săn cùng bầy nhưng muốn thắng một mình.', 'Âm thầm để đồng bọn bị loại dần.'],
  phan_boi: ['🗡️', 'Biết ai là Sói, không tham gia cắn.', 'Làm nhiễu thông tin của Dân.'],
  phap_su_soi: ['🧙', 'Mỗi đêm xem 1 người có phải Tiên Tri không. Không biết ai là Sói.', 'Tìm Tiên Tri rồi dẫn dắt phiếu.'],
  chan_doi: ['🥀', 'Không có chức năng đêm.', 'Đáng ngờ vừa đủ, đừng lộ liễu.'],
  thoi_sao: ['🪈', 'Mỗi đêm thôi miên 2 người.', 'Tỏ ra vô hại.'],
  nhan_ban: ['🪞', 'Đêm đầu chọn 1 người, người đó chết thì nhận vai của họ.', 'Chọn người dễ bị chú ý.'],
  giao_chu: ['🕯️', 'Mỗi đêm kết nạp 1 người vào giáo phái.', 'Sống lâu quan trọng hơn nổi bật.']
};
