import { useState } from 'react';
import { ROLES, fillVillagers, balance } from '../../shared/roles.js';
import { GUIDE, TEAMS } from './guide.js';
import { socket } from './socket.js';
import Identity, { Ava } from './Identity.jsx';
import { colorsOf, CHARACTER_MODELS, DEFAULT_CHARACTER } from './look.js';
export default function Lobby({ room, isHost, myId, look, onLook, avatars, onError }) {
  const [copied, setCopied] = useState(false);
  const { config, players } = room, cfg = fillVillagers(config.roles, players.length), score = balance(cfg);
  const deckCount = Object.values(cfg).reduce((sum, count) => sum + (Number(count) || 0), 0), missing = players.length - deckCount;
  const colors = colorsOf(players), mine = players.find(p => p.id === myId);
  const send = (part, k, v) => socket.emit('room:config', { ...config, [part]: { ...config[part], [k]: v } });
  return <div className="cols">
    <section className="card">
      <h2>Phòng <span className="code">{room.code}</span></h2>
      <button className="go" onClick={() => navigator.clipboard.writeText(`${location.origin}?room=${room.code}`).then(() => setCopied(true))}>{copied ? 'Đã chép link' : 'Sao chép link mời'}</button>
      {mine && <Identity look={look} onChange={onLook} name={mine.name} photo={mine.photo} />}
      <label className="character-choice"><span>Nhân vật của bạn</span>
        <select value={look.character || DEFAULT_CHARACTER} onChange={e => onLook({ character: e.target.value })}>
          <option value="procedural">Chibi cổ điển</option>
          {CHARACTER_MODELS.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
        </select>
        <small>Model được giữ cho các ván sau trên thiết bị này.</small>
      </label>
      <h3>Người chơi {players.length}/30</h3>
      {players.map(p => <div className="row" key={p.id}><Ava src={avatars[p.id] || p.photo} name={p.name} color={colors[p.id]} /><span>{p.name}</span>{p.id === room.hostId && <em>Chủ phòng</em>}</div>)}
      {isHost ? <button className="go" onClick={() => socket.emit('game:start', r => onError(r.error || ''))}>Bắt đầu ván</button> : <p>Chờ chủ phòng bắt đầu.</p>}
    </section>
    <section className="card">
      <h2>Bộ bài Ultimate Deluxe</h2>
      <p>Cân bằng {score > 0 && '+'}{score}: {score > 2 ? 'nghiêng về Dân' : score < -2 ? 'nghiêng về Sói' : 'khá cân'}</p>
      <p className={cfg.dan_lang > 15 || missing !== 0 ? 'deck-warning' : 'deck-ok'}>
        Bộ bài: {deckCount}/{players.length} lá · Dân Làng {cfg.dan_lang}/15 · Sói {cfg.soi || 0}/15
        {cfg.dan_lang > 15 ? ' — Dân Làng vượt giới hạn, hãy thêm lá chức năng khác.' : missing > 0 ? ` — Còn thiếu ${missing} lá.` : missing < 0 ? ` — Thừa ${-missing} lá.` : ''}
      </p>
      <div className="bar"><i style={{ left: `${50 - Math.max(-20, Math.min(20, score)) * 2.4}%` }} /></div>
      <div className="row"><span>Dân</span>Sói</div>
      {Object.entries(TEAMS).map(([team, title]) => <div key={team}><h3>{title}</h3><div className="grid">{Object.entries(ROLES).filter(([, r]) => r.team === team && r.max > 0).map(([k, r]) => { const v = cfg[k] || 0; return <div className={`role ${team} ${v ? 'on' : ''}`} key={k}>
        <b className="icon">{GUIDE[k][0]}</b><span>{r.name}</span><small>{r.pt > 0 && '+'}{r.pt} điểm, tối đa {r.max}</small>
        <div className="step">{isHost && <button aria-label={`Bớt ${r.name}`} disabled={!v} onClick={() => send('roles', k, v - 1)}>−</button>}<b>{v}</b>{isHost && <button aria-label={`Thêm ${r.name}`} disabled={v >= r.max} onClick={() => send('roles', k, v + 1)}>+</button>}</div>
      </div>; })}</div></div>)}
      <h3>Thời gian (giây)</h3>
      {[['night', 'Đêm', 10, 180], ['discuss', 'Thảo luận', 30, 600], ['vote', 'Bỏ phiếu', 10, 180], ['defense', 'Biện minh', 5, 60], ['judge', 'Phán quyết', 5, 30]].map(([k, label, min, max]) => { const current = config.times[k] ?? (k === 'defense' ? 15 : k === 'judge' ? 10 : k === 'night' ? 40 : k === 'discuss' ? 120 : 30); const save = e => +e.target.value !== current && send('times', k, e.target.value); return <label className="row" key={k}>
        <span>{label}</span><input type="range" min={min} max={max} step="5" key={current} defaultValue={current} disabled={!isHost} onInput={e => e.target.nextSibling.value = e.target.value} onPointerUp={save} onKeyUp={save} /><output>{current}</output></label>; })}
      <label className="row"><span>Hiện vai khi chết</span><input type="checkbox" checked={config.reveal} disabled={!isHost} onChange={e => socket.emit('room:config', { ...config, reveal: e.target.checked })} /></label>
    </section>
  </div>;
}
