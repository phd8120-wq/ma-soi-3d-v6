import { ROLES, fillVillagers, balance } from '../../shared/roles.js';
import { socket } from './socket.js';
export default function Lobby({ room, isHost, onError }) {
  const { config, players } = room, cfg = fillVillagers(config.roles, players.length), score = balance(cfg);
  const send = (part, k, v) => socket.emit('room:config', { ...config, [part]: { ...config[part], [k]: v } });
  return <>
    <h2>Phòng {room.code}</h2>
    <button onClick={() => navigator.clipboard.writeText(`${location.origin}?room=${room.code}`)}>Sao chép link mời</button>
    <h3>Người chơi ({players.length}/30)</h3>
    <ul className="chips">{players.map(p => <li key={p.id}>{p.photo && <img src={p.photo} alt="" />}{p.name}{p.id === room.hostId && ' 👑'}</li>)}</ul>
    <h3>Bộ bài</h3>
    <p className="score">Cân bằng {score > 0 ? '+' : ''}{score}: {score > 2 ? 'nghiêng về Dân' : score < -2 ? 'nghiêng về Sói' : 'khá cân'}</p>
    {[['dan', 'Phe Dân'], ['soi', 'Phe Sói'], ['rieng', 'Phe thứ ba']].map(([team, title]) => <section key={team}><h4>{title}</h4>{Object.entries(ROLES).filter(([, r]) => r.team === team).map(([k, r]) => { const v = cfg[k] || 0; return <div className="row" key={k}>
      <span>{r.name}</span>
      {k !== 'dan_lang' && isHost && <button aria-label={`Bớt ${r.name}`} onClick={() => send('roles', k, v - 1)}>−</button>}
      <b>{v}</b>
      {k !== 'dan_lang' && isHost && <button aria-label={`Thêm ${r.name}`} onClick={() => send('roles', k, v + 1)}>+</button>}
    </div>; })}</section>)}
    <label className="row"><span>Hiện vai khi chết</span><input type="checkbox" checked={config.reveal} disabled={!isHost} onChange={e => socket.emit('room:config', { ...config, reveal: e.target.checked })} /></label>
    <h3>Thời gian (giây)</h3>
    {[['night', 'Ban đêm'], ['discuss', 'Thảo luận'], ['vote', 'Bỏ phiếu']].map(([k, label]) => <label className="row" key={k}>
      <span>{label}</span><input type="number" key={config.times[k]} defaultValue={config.times[k]} disabled={!isHost} onBlur={e => send('times', k, e.target.value)} />
    </label>)}
    {isHost ? <button className="go" onClick={() => socket.emit('game:start', r => onError(r.error || ''))}>Bắt đầu ván</button> : <p>Chờ chủ phòng bắt đầu.</p>}
  </>;
}
