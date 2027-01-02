// Nền sảnh chờ: rừng đêm dưới trăng máu, đàn Ma Sói rình trong sương. Vẽ hoàn toàn bằng SVG, CSS và Canvas.
import { useEffect, useRef } from 'react';

// ngẫu nhiên có hạt giống: mỗi lần mở trang, khu rừng vẫn y như cũ
const seeded = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const n1 = v => v.toFixed(1);
// để hở (không có Z) thì vẫn được tô kín nhưng không kẻ viền ở cạnh nối
const line = (pts, end = 'Z') => 'M' + pts.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L') + end;

/* ---------- cây ---------- */
function pine(r, x, base, h) {
  const w = h * (0.17 + r() * 0.07), tiers = 7, left = [], right = [];
  for (let i = 1; i <= tiers; i++) {
    const y = base - h + (h * 0.94 * i) / tiers, half = (w * i) / tiers;
    left.push([x - half * (1 + r() * 0.35), y + r() * 8], [x - half * 0.34, y - h * 0.03]);
    right.push([x + half * (1 + r() * 0.35), y + r() * 8], [x + half * 0.34, y - h * 0.03]);
  }
  return line([[x, base - h], ...left, [x - h * 0.02, base], [x + h * 0.02, base], ...right.reverse()]);
}
function forest(seed, count, minH, maxH, base) {
  const r = seeded(seed);
  let d = '';
  for (let i = 0; i < count; i++) d += pine(r, (i + r() * 0.9) * (1600 / count), base + r() * 14, minH + r() * (maxH - minH));
  return d + `M0 ${base}H1600V520H0Z`;
}
const FOREST = [forest(11, 46, 90, 190, 420), forest(23, 30, 110, 250, 455), forest(37, 18, 120, 300, 505)];

// cây khô: cành rẽ nhánh, càng xa gốc càng mảnh
function deadTree(seed) {
  const r = seeded(seed), out = [];
  (function grow(x, y, a, len, w, depth) {
    const bend = (r() - 0.5) * 0.5, mx = x + Math.cos(a + bend) * len * 0.5, my = y + Math.sin(a + bend) * len * 0.5;
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    out.push({ d: `M${n1(x)} ${n1(y)}Q${n1(mx)} ${n1(my)} ${n1(ex)} ${n1(ey)}`, w });
    if (depth <= 0) return;
    grow(ex, ey, a - 0.25 - r() * 0.5, len * (0.68 + r() * 0.14), w * 0.62, depth - 1);
    grow(ex, ey, a + 0.25 + r() * 0.5, len * (0.6 + r() * 0.16), w * 0.55, depth - 1);
    if (r() < 0.45) grow(mx, my, a + (r() < 0.5 ? -1.2 : 1.2), len * 0.4, w * 0.35, Math.max(0, depth - 3));
  })(150, 600, -Math.PI / 2 + 0.08, 170, 34, 6);
  return out;
}
const DEAD = [deadTree(5), deadTree(91)];
const DeadTree = ({ k, className }) => <svg className={className} viewBox="-60 0 420 600" preserveAspectRatio="xMidYMax meet">
  {DEAD[k].map((b, i) => <path key={i} d={b.d} strokeWidth={b.w} />)}</svg>;

/* ---------- ma sói ---------- */
// rìa lông lởm chởm: chia nhỏ từng cạnh rồi đẩy đỉnh giữa ra ngoài
function fur(pts, amp = 9, step = 17, seed = 3) {
  const r = seeded(seed), out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, k = Math.max(1, Math.round(len / step));
    for (let j = 0; j < k; j++) {
      const m = (j + 0.5) / k, e = amp * (0.35 + r() * 0.9);
      out.push([x0 + dx * m + (dy / len) * e, y0 + dy * m - (dx / len) * e], [x0 + (dx * (j + 1)) / k, y0 + (dy * (j + 1)) / k]);
    }
  }
  return out;
}
// ma sói nhìn thẳng, gù vai, nhe nanh: vẽ nửa trái rồi lật sang phải
const BODY = line([[201, 420], [22, 420], ...fur([[22, 420], [14, 330], [42, 232], [40, 190], [66, 152], [112, 132], [150, 148]], 13, 21), [201, 160]], '');
const HEAD = line([[201, 96], ...fur([[172, 100], [128, 24]], 5, 24, 7), ...fur([[128, 24], [122, 112], [104, 158], [118, 176], [96, 206], [136, 212], [128, 246], [164, 252], [176, 292], [201, 300]], 7, 20, 9)], '');
function WolfHalf() {
  return <g>
    <path className="coat" d={BODY} />
    <path className="coat head" d={HEAD} />
    <path d="M134 44 134 100 160 100Z" fill="#2a0508" />
    <path d="M200 120 184 170 200 214Z" fill="#1b1216" />
    <path d="M122 158 182 184 178 192 124 174Z" fill="#000" />
    <path className="eye" d="M132 172 176 188Q158 200 140 186Z" />
    <ellipse cx="160" cy="186" rx="2" ry="6" fill="#200000" />
    <path d="M200 208 182 214Q184 228 200 231Z" fill="#000" />
    <path d="M200 232 160 240 150 232 170 280 200 290Z" fill="#200203" />
    <path d="M160 240 170 265 175 242ZM181 238 185 250 189 238ZM192 237 196 247 200 237ZM170 278 178 256 183 281ZM188 283 192 271 196 286Z" fill="#d9d0c0" />
    {/* bàn tay vuốt */}
    <path className="coat" d={line(fur([[24, 420], [34, 368], [62, 338], [108, 344], [128, 372], [110, 420]], 7, 16, 13))} />
    <path d="M62 344Q48 372 56 404Q58 374 74 352ZM86 344Q80 380 92 414Q88 376 100 350ZM110 352Q112 384 128 408Q118 378 122 362ZM38 364Q20 378 22 400Q30 382 48 372Z" fill="#b9ad9a" />
  </g>;
}
const Werewolf = ({ className }) => <svg className={'werewolf ' + className} viewBox="0 0 400 420">
  <WolfHalf /><g transform="matrix(-1 0 0 1 400 0)"><WolfHalf /></g></svg>;

// sói tru trên mỏm đá, in bóng lên trăng
const HOWLER = line([[50, 12], [68, 28], [80, 42], [94, 36], [114, 28], [106, 52], [114, 66], ...fur([[114, 66], [134, 98], [154, 134], [165, 170], [164, 186]], 6, 14, 17), [178, 186], [197, 172], [194, 190], [176, 198], [118, 199], [122, 189], [138, 183], [114, 168], [108, 199], [90, 199], [95, 189], [92, 152], ...fur([[92, 152], [78, 120], [70, 82], [68, 62]], 6, 14, 19), [60, 48], [46, 27], [66, 40]]);
const CRAG = line(fur([[-6, 300], [18, 262], [30, 266], [40, 236], [56, 232], [60, 204], [86, 196], [196, 198], [208, 218], [192, 228], [214, 262], [204, 268], [226, 300]], 4, 15, 29));
// người sói lao tới, vươn vuốt
const LEAPER = line([[18, 58], [48, 44], [60, 18], [68, 42], ...fur([[68, 42], [102, 30], [146, 30], [184, 52], [216, 80]], 9, 16, 23), [250, 70], [296, 46], [272, 84], [228, 100], [222, 110], [240, 128], [276, 138], [296, 160], [280, 154], [278, 168], [266, 152], [226, 144], [194, 118], [162, 106], [146, 122], [130, 146], [150, 172], [138, 168], [134, 180], [118, 158], [110, 134], [110, 106], [98, 98], [72, 118], [36, 126], [6, 146], [20, 124], [0, 128], [24, 112], [4, 104], [44, 100], [72, 92], [78, 84], [56, 84], [30, 80], [52, 70]]);

const EYES = [[25, 64, 1, 0], [31, 76, 0.7, -3], [41, 69, 0.55, -6], [61, 72, 0.65, -1.5], [68, 66, 0.9, -4.5], [74, 81, 0.75, -7]];

/* ---------- tàn lửa và sương trên canvas ---------- */
function useAmbient(ref) {
  useEffect(() => {
    const c = ref.current, x = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sprite = (inner, outer) => {
      const s = document.createElement('canvas'); s.width = s.height = 128;
      const g = s.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, inner); grad.addColorStop(1, outer); g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      return s;
    };
    const mist = sprite('rgba(150,116,128,.17)', 'rgba(150,116,128,0)'), spark = sprite('rgba(255,120,40,.9)', 'rgba(220,20,20,0)');
    let w, h, raf, last;
    const r = Math.random;
    const ember = (y = r()) => ({ x: r(), y, v: 0.025 + r() * 0.07, size: 0.8 + r() * 2.2, sway: r() * 7, ash: r() < 0.3 });
    const embers = Array.from({ length: matchMedia('(max-width: 700px)').matches ? 55 : 110 }, () => ember());
    const fogs = Array.from({ length: 16 }, (_, i) => ({ x: r(), y: 0.55 + (i % 4) * 0.12 + r() * 0.05, s: 0.8 + r(), v: (0.006 + r() * 0.012) * (i % 2 ? 1 : -1) }));
    const resize = () => { w = c.width = c.clientWidth; h = c.height = c.clientHeight; if (still) draw(0, 0); };
    function draw(t, dt) {
      x.clearRect(0, 0, w, h);
      for (const f of fogs) {
        f.x = (f.x + f.v * dt + 1.4) % 1.4;
        const fw = Math.max(320, w * 0.45) * f.s, fh = fw * 0.38;
        x.drawImage(mist, (f.x - 0.2) * w - fw / 2, f.y * h + Math.sin(t * 0.3 + f.s * 9) * 10 - fh / 2, fw, fh);
      }
      for (const e of embers) {
        e.y -= e.v * dt;
        if (e.y < -0.05) Object.assign(e, ember(1.05));
        const px = (e.x + Math.sin(t * 0.7 + e.sway) * 0.015) * w, py = e.y * h, a = 0.55 + Math.sin(t * 6 + e.sway * 5) * 0.35;
        x.globalAlpha = Math.min(a, Math.max(0, e.y * 1.6));
        if (e.ash) { x.fillStyle = '#8d8085'; x.fillRect(px, py, e.size * 1.6, e.size); }
        else { x.drawImage(spark, px - e.size * 4, py - e.size * 4, e.size * 8, e.size * 8); x.fillStyle = '#ffd0a0'; x.fillRect(px - e.size / 3, py - e.size / 3, e.size * 0.7, e.size * 0.7); }
        x.globalAlpha = 1;
      }
    }
    const loop = ms => { const t = ms / 1000; draw(t, Math.min(0.05, t - (last ?? t))); last = t; raf = requestAnimationFrame(loop); };
    addEventListener('resize', resize); resize();
    if (!still) raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, []);
}

export default function Backdrop() {
  const canvas = useRef();
  useAmbient(canvas);
  return <div className="backdrop" aria-hidden="true">
    <div className="bloodmoon">
      <svg viewBox="0 0 100 100">{[[34, 32, 11], [62, 24, 6], [68, 58, 14], [38, 70, 8], [22, 52, 5], [52, 46, 4]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</svg>
    </div>
    <div className="cloud c1" /><div className="cloud c2" /><div className="cloud c3" />
    <svg className="woods far" viewBox="0 0 1600 520" preserveAspectRatio="xMidYMax slice"><path d={FOREST[0]} /></svg>
    <div className="fogband f1" />
    <svg className="howler" viewBox="0 0 220 300"><path d={CRAG} /><path d={HOWLER} /><ellipse cx="80" cy="46" rx="3.2" ry="1.8" className="eye" transform="rotate(35 80 46)" /></svg>
    <svg className="woods mid" viewBox="0 0 1600 520" preserveAspectRatio="xMidYMax slice"><path d={FOREST[1]} /></svg>
    <div className="leaper"><svg viewBox="0 0 300 184"><path d={LEAPER} /><path className="eye" d="M36 52 52 55 44 60Z" /></svg></div>
    <div className="fogband f2" />
    <svg className="woods near" viewBox="0 0 1600 520" preserveAspectRatio="xMidYMax slice"><path d={FOREST[2]} /></svg>
    {EYES.map(([left, top, size, delay]) => <div className="lurk" key={left} style={{ left: left + '%', top: top + '%', '--k': size, animationDelay: delay + 's' }}><i /><i /></div>)}
    <DeadTree k={0} className="deadtree left" /><DeadTree k={1} className="deadtree right" />
    <Werewolf className="w1" /><Werewolf className="w2" /><Werewolf className="w3" />
    <canvas ref={canvas} />
    <svg className="slash" viewBox="0 0 200 200"><path d="M18 40Q96 82 178 186Q84 104 18 40ZM48 18Q128 66 194 156Q116 82 48 18ZM6 74Q70 116 140 196Q58 134 6 74Z" /></svg>
    <div className="vignette" />
  </div>;
}
