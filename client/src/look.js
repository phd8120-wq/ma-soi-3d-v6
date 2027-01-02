// Ảnh đại diện và "màu máu" của người chơi: bảng màu, nén ảnh trên trình duyệt, nhớ lại lần sau.

// 30 màu cho tối đa 30 người, xếp xen kẽ để hai người cạnh nhau khác hẳn nhau
export const PLAYER_COLORS = ['#ef3b4a', '#2f7df6', '#ffc61a', '#9b4dff', '#ff7a1a', '#12c2b0', '#ff5fa8', '#8ee02a', '#38c6ff', '#b5651d',
  '#c81e78', '#f2f2f2', '#4b4ad9', '#ff8f7a', '#0f8a6a', '#d9a5ff', '#a8202f', '#ffee8a', '#1c4f9c', '#7fe8c4',
  '#4a4f5c', '#d4a96a', '#ff3df2', '#6b8e23', '#9fd4ff', '#ffb347', '#6a2c91', '#007f99', '#1f9d2f', '#9aa6b8'];


// Các model GLB có sẵn trong public/models. Dùng cùng một danh sách cho sảnh và trận đấu.
export const CHARACTER_MODELS = [
  ['mr_stumble', 'Mr Stumble'], ['ninja', 'Ninja'], ['samurai', 'Samurai'], ['soldier', 'Soldier'],
  ['wizard', 'Wizard'], ['tourist', 'Tourist'], ['snow', 'Snow'], ['astronaut', 'Astronaut'],
  ['farmer', 'Farmer'], ['miner', 'Miner'], ['police', 'Police'], ['fire_fighter', 'Fire Fighter'],
  ['dr_egg', 'Dr Egg'], ['elf', 'Elf'], ['banana_guy', 'Banana Guy'], ['pinegator', 'Pinegator'],
  ['yeti', 'Yeti'], ['monster', 'Monster'], ['panda', 'Panda'], ['mummy', 'Mummy'],
  ['skeleton', 'Skeleton'], ['queen', 'Queen'], ['king', 'King'], ['capt_goldheart', 'Captain Goldheart'],
  ['chicken', 'Chicken'], ['baby_chicken', 'Baby Chicken'], ['willy_penguin_stumble_guys', 'Willy Penguin'],
  ['lionel_pessi', 'Lionel Pessi'], ['luis_baller', 'Luis Baller'], ['oliver_kaan', 'Oliver Kaan'],
  ['kiara', 'Kiara'], ['punk', 'Punk'], ['silver_fox', 'Silver Fox'],
  ['warrior_stumble_guys__like', 'Warrior'], ['zoro_stumble_guys', 'Zoro'],
  ['stumble_guys_mercado_livre_csm_ai', 'Mercado Livre']
].map(([id, name]) => ({ id, name }));
export const DEFAULT_CHARACTER = 'mr_stumble';
export const isCharacterModel = id => CHARACTER_MODELS.some(model => model.id === id);

// ai đã chọn thì giữ màu đã chọn; người chưa chọn nhận màu còn trống trong bảng
export function colorsOf(players) {
  const used = new Set(players.map(p => p.color).filter(Boolean));
  const free = PLAYER_COLORS.filter(c => !used.has(c));
  const list = free.length ? free : PLAYER_COLORS;
  let i = 0;
  return Object.fromEntries(players.map(p => [p.id, p.color || list[i++ % list.length]]));
}

const MAX_FILE = 100 * 1024 * 1024;
const MAX_DATA = 48000; // độ dài chuỗi gửi đi, khoảng 35 KB; server chặn ở 60000

// cắt vuông ở giữa rồi thu về 160px: giảm từng nửa để ảnh nhỏ vẫn sắc nét
function square(img, size) {
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  let src = img, sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2, w = side;
  for (;;) {
    const next = Math.max(size, Math.ceil(w / 2)), c = document.createElement('canvas');
    c.width = c.height = next;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.fillStyle = '#1c1719'; x.fillRect(0, 0, next, next); // ảnh nền trong suốt không bị thành đen thui
    x.drawImage(src, sx, sy, w, w, 0, 0, next, next);
    if (next === size) return c;
    src = c; sx = sy = 0; w = next;
  }
}

export async function compressImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('Tệp này không phải ảnh.');
  if (file.size >= MAX_FILE) throw new Error('Ảnh phải nhỏ hơn 100MB.');
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error();
    for (const size of [160, 128, 96]) {
      const c = square(img, size);
      for (const q of [0.86, 0.72, 0.58]) {
        const data = c.toDataURL('image/jpeg', q);
        if (data.startsWith('data:image/jpeg') && data.length <= MAX_DATA) return data;
      }
    }
    throw new Error();
  } catch {
    throw new Error('Trình duyệt không đọc được ảnh này. Hãy thử ảnh JPG, PNG hoặc WebP.');
  } finally { URL.revokeObjectURL(url); }
}

const load = () => { try { return JSON.parse(localStorage.getItem('look')); } catch { return null; } };
let look = { color: null, avatar: null, character: DEFAULT_CHARACTER, ...load() };
if (look.character !== 'procedural' && !isCharacterModel(look.character)) look.character = DEFAULT_CHARACTER;
export const getLook = () => look;
export function saveLook(patch) {
  look = { ...look, ...patch };
  try { localStorage.setItem('look', JSON.stringify(look)); } catch {}
  return look;
}
