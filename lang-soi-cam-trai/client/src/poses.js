// Tư thế riêng cho từng kỹ năng. Hàm thuần: nhận thời gian, trả về góc khớp.
// t: giây tính từ lúc ra lệnh; u: giây tính từ lúc nhân vật tới nơi (bắt đầu diễn)
// arm = [tay trái, tay phải]: x âm = giơ ra trước, z dương = dang ra ngoài
// lean: cúi (+) / ngửa (-); roll: nghiêng người; turn: xoay người; hop: nhảy; nod, shake: đầu
const { sin, cos, abs, min, max, exp, PI } = Math;
const ramp = (v, a, b) => min(1, max(0, (v - a) / (b - a))); // 0→1 khi v đi từ a tới b
const both = v => [v, v];

// Bắn: tính theo t vì mũi tên rời tay đúng lúc release (khớp delay của Arrow trong Village)
function aim(t, release) {
  const draw = ramp(t, release - 0.35, release), kick = t < release ? 0 : exp(-(t - release) * 7);
  return { arm: [-1.5 + draw * 0.35 - kick * 0.5, -1.57 - kick * 0.7], spread: [-0.45 + draw * 0.3, -0.05], turn: -0.3 * draw * (1 - ramp(t, release, release + 0.25)), lean: -0.08 * draw - 0.3 * kick };
}
// Ném: vung tay ra sau rồi quăng, vật rời tay đúng lúc tới nơi (t = run)
function toss(t, run) {
  const back = ramp(t, run - 0.5, run - 0.12), fling = ramp(t, run - 0.12, run + 0.1), rest = ramp(t, run + 0.4, run + 0.8);
  return { arm: [-0.3 * back * (1 - rest), (-2.9 * back * (1 - fling) - 1.3 * fling) * (1 - rest)], spread: [0.25, 0.2 + 0.6 * back * (1 - fling)], turn: (0.5 * back * (1 - fling) - 0.25 * fling) * (1 - rest), lean: (-0.2 * back * (1 - fling) + 0.3 * fling) * (1 - rest) };
}

// [số giây kể từ lúc ra lệnh mà tư thế còn hiệu lực, hàm tư thế]
const shots = {
  shoot: t => aim(t, 0.4),
  cupid: (t, run) => aim(t, t < run + 0.35 ? run : run + 0.7),
  sling: (t, run) => aim(t, t < run + 0.35 ? run : run + 0.7),
  save: toss, poison: toss
};
const acts = {
  // Tu Sĩ: giơ thánh giá lên cao rồi cúi đầu
  bless: u => ({ arm: [-1.2, -2.9 + sin(u * 3) * 0.1], spread: [-0.3, 0.85], nod: 0.35 * ramp(u, 0.5, 0.9), lean: -0.1 }),
  // Bà Già: chống lưng, vung gậy xua đuổi
  hag: u => ({ arm: [0.5, -1.9 + sin(u * 14) * 0.8], spread: [0.5, 0.2], lean: 0.3, shake: sin(u * 14) * 0.25 }),
  // Kẻ Phá Rối: hai tay khích bác, nhảy chồm chồm
  incite: u => ({ arm: [-2.2 + sin(u * 12) * 0.7, -2.2 - sin(u * 12) * 0.7], spread: [0.85, 0.85], hop: abs(sin(u * 8)) * 0.45, lean: 0.12 }),
  // Tiên Tri Chức Năng: đưa tay dò quanh
  aura: u => ({ arm: both(-1.55), spread: [0.35 + sin(u * 5) * 0.45, 0.35 - sin(u * 5) * 0.45], lean: 0.2, shake: sin(u * 2.5) * 0.3 }),
  // Tiên Tri Sói: vẽ vòng phép
  sorc: u => ({ arm: [-1.4 + sin(u * 9) * 0.6, -1.4 + sin(u * 9 + PI / 2) * 0.6], spread: [0.4 + cos(u * 9) * 0.35, 0.4 + cos(u * 9 + PI / 2) * 0.35], lean: -0.15 }),
  // Nhân Bản: soi gương, nghiêng đầu ngắm
  mirror: u => ({ arm: [-0.2, -1.5], spread: [0.2, -0.25], roll: sin(u * 4) * 0.12, shake: sin(u * 4) * 0.35 }),
  // Giáo Chủ: dang hai tay, lắc lư cầu nguyện
  cult: u => ({ arm: both(-2.3 + sin(u * 3) * 0.2), spread: both(1.1), roll: sin(u * 3.5) * 0.12, nod: -0.3 }),
  // Pháp Sư Câm: nhấc bao lên rồi chụp xuống
  mute: u => { const down = ramp(u, 0.45, 0.65); return { arm: both(-2.9 + down * 2), spread: both(1 - down * 0.75), lean: -0.25 + down * 0.6, hop: sin(ramp(u, 0, 0.55) * PI) * 0.8 }; },
  // Người Rung Chuông: kéo dây chuông luân phiên
  bell: u => { const s = sin(u * 9); return { arm: [-2.3 + s * 0.6, -2.3 - s * 0.6], spread: both(0.65), roll: s * 0.1, hop: abs(s) * 0.2 }; },
  // Kẻ Thổi Sáo: nâng sáo, đung đưa theo nhạc
  pipe: u => ({ arm: [-2 + sin(u * 11) * 0.1, -2 - sin(u * 11) * 0.1], spread: both(-0.45), roll: sin(u * 4) * 0.18, turn: sin(u * 4) * 0.3, hop: abs(sin(u * 4)) * 0.15 }),
  // Hội Tam Điểm: vẫy chào đồng hội
  mason: u => ({ arm: [0, -2.7], spread: [0.2, 0.95 + sin(u * 11) * 0.4], nod: max(0, sin(u * 5)) * 0.2 }),
  // Con Bệnh: ôm bụng, hắt hơi
  sick: u => ({ arm: both(-0.7), spread: both(-0.5), lean: 0.35 + max(0, sin(u * 7)) * 0.3, roll: sin(u * 5) * 0.12, nod: max(0, sin(u * 7)) * 0.4 }),
  // Kẻ Say tỉnh rượu: lắc đầu, vươn vai
  sober: u => ({ arm: both(-2.9 * ramp(u, 0.6, 0.9)), spread: both(0.2 + 0.85 * ramp(u, 0.6, 0.9)), shake: sin(u * 18) * 0.6 * (1 - ramp(u, 0.4, 0.8)), lean: -0.15 * ramp(u, 0.6, 0.9) }),
  // Nhân Bản nhận vai: mừng rỡ
  inherit: u => ({ arm: both(-2.7), spread: both(0.95), hop: abs(sin(u * 7)) * 0.7, turn: sin(u * 3.5) * 0.5 })
};

export const SHOTS = Object.keys(shots);
// t: giây từ lúc ra lệnh, tl: giây trong chuyến đi hiện tại, run/act: thời lượng chạy và diễn
export function pose(kind, t, tl, run, act) {
  if (shots[kind]) return t < run + 1.2 ? shots[kind](t, run) : null;
  return acts[kind] && tl > run && tl < run + act ? acts[kind](tl - run) : null;
}
