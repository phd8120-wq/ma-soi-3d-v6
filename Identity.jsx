import { useState } from 'react';
import { PLAYER_COLORS, compressImage } from './look.js';

// ảnh đại diện kèm chấm màu nhận diện; chưa có ảnh thì hiện chữ cái đầu
export function Ava({ src, name, color, size = 30 }) {
  return <span className="who" style={{ '--c': color || '#7f1d1d', '--s': size + 'px' }}>
    {src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : <b>{[...(name || '?')][0]}</b>}
    {color && <i aria-hidden="true" />}
  </span>;
}

// hàng chọn danh tính: ảnh | tên (children) | "Chọn màu máu"
export default function Identity({ look, onChange, name, photo, children }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // chọn lại đúng tệp cũ vẫn nhận
    if (!file) return;
    setBusy(true); setProblem('');
    try { onChange({ avatar: await compressImage(file) }); }
    catch (err) { setProblem(err.message); }
    setBusy(false);
  }
  const src = look.avatar || photo;
  return <div className="identity">
    <div className="idrow">
      <div className="upload">
        <label title="Tải ảnh đại diện (dưới 100MB)" style={{ '--c': look.color || '#7f1d1d' }}>
          {busy ? <span className="spin" /> : src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">📷</span>}
          <input type="file" accept="image/*" aria-label="Tải ảnh đại diện" onChange={pick} disabled={busy} />
        </label>
        {look.avatar ? <button type="button" className="clear" aria-label="Bỏ ảnh đại diện" onClick={() => onChange({ avatar: null })}>✕</button> : <small>Tải ảnh</small>}
      </div>
      <div className="idname">{children ?? <b>{name}</b>}</div>
      <button type="button" className="blood" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="drop-swatch" style={{ '--c': look.color || 'transparent' }} />
        <small>Chọn màu máu</small>
      </button>
    </div>
    {problem && <p role="alert">{problem}</p>}
    {open && <div className="palette" role="group" aria-label="Chọn màu máu">
      {PLAYER_COLORS.map(c => <button type="button" key={c} className={look.color === c ? 'sel' : ''} style={{ background: c }} aria-label={`Màu ${c}`} aria-pressed={look.color === c} onClick={() => onChange({ color: c })} />)}
      <label className="custom"><input type="color" value={look.color || '#b91c1c'} onChange={e => onChange({ color: e.target.value })} /><span>Màu tùy ý</span></label>
      <button type="button" className="auto" onClick={() => onChange({ color: null })}>Để làng tự chọn</button>
    </div>}
  </div>;
}
