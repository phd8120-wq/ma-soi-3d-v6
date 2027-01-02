// mỗi chỗ ngồi một màu riêng cho lều, nhân vật và chấm chú thích
export const colorOf = i => `hsl(${Math.round(i * 137.5) % 360}, ${i % 2 ? 60 : 80}%, ${[55, 40, 68][i % 3]}%)`;
export const Ava = ({ p, i }) => p.photo ? <img className="ava" style={{ borderColor: colorOf(i) }} src={p.photo} alt="" referrerPolicy="no-referrer" /> : <i className="ava" style={{ background: colorOf(i) }}>{p.name[0]}</i>;
