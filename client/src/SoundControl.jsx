import { useState } from 'react';
import { prefs, setPref } from './sound.js';
export default function SoundControl() {
  const [p, set] = useState({ ...prefs });
  const up = (k, v) => { setPref(k, v); set({ ...prefs }); };
  return <>
    <button aria-label={p.mute ? 'Bật âm thanh' : 'Tắt âm thanh'} onClick={() => up('mute', !p.mute)}>{p.mute ? '🔇' : '🔊'}</button>
    <details className="sound"><summary aria-label="Chỉnh âm lượng">🎚️</summary><div className="card">
      {[['bgm', 'Nhạc nền'], ['sfx', 'Hiệu ứng']].map(([k, label]) => <label className="row" key={k}><span>{label}</span><input type="range" min="0" max="1" step="0.05" value={p[k]} onChange={e => up(k, +e.target.value)} /></label>)}
    </div></details>
  </>;
}
