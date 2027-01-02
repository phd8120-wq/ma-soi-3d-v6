// Lò xo giảm chấn: giá trị đuổi theo đích và nảy qua lại một chút. zeta càng nhỏ càng nảy.
export function spring(s, target, dt, freq, zeta) {
  const w = freq * Math.PI * 2, n = Math.ceil(dt * 120), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (w * w * (target - s.x) - 2 * zeta * w * s.v) * h; s.x += s.v * h; }
  return s.x;
}
