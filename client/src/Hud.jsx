import { useEffect, useState } from 'react';
import { Ava } from './Identity.jsx';
import { colorsOf } from './look.js';
import { play } from './sound.js';
import { ROLES } from '../../shared/roles.js';
import { socket } from './socket.js';
const PHASE = { night: 'Đêm', day: 'Thảo luận ngày', vote: 'Bỏ phiếu ngày', verdict: 'Phán quyết ngày', chosen: 'Đưa lên giàn, ngày', defense: 'Biện minh, ngày', judge: 'Biểu quyết sống chết, ngày', hunter: 'Thợ Săn ra tay, ngày', ended: 'Kết thúc ngày' };
const WIN = { hoa: 'Không còn ai sống sót',  dan: 'Phe Dân thắng', soi: 'Phe Sói thắng', chan_doi: 'Kẻ Chán Đời thắng', cap_doi: 'Cặp đôi thắng', thoi_sao: 'Kẻ Thổi Sáo thắng', soi_don: 'Sói Đơn Độc thắng', giao_chu: 'Giáo Chủ thắng', ma_ca_rong: 'Ma Cà Rồng thắng' };
export default function Hud({ room, me, chat, avatars }) {
  const colors = colorsOf(room.players), face = (id, size) => { const p = room.players.find(q => q.id === id); return p && <Ava src={avatars[id] || p.photo} name={p.name} color={colors[id]} size={size} />; };
  const [text, setText] = useState('');
  const mine = room.players.find(p => p.id === me?.id);
  const gag = room.muted === me?.id && !['night', 'hunter', 'lobby', 'ended'].includes(room.phase);
  const hush = mine?.alive && ['chosen', 'defense'].includes(room.phase) && !room.accused.includes(me.id);
  return <>
    {room.players.map(p => <div className="row" key={p.id}>
      {face(p.id)}
      <span className={p.alive ? '' : 'dead'}>{p.name}{p.role && `: ${ROLES[p.role].name}`}</span>
      <small>{p.alive ? 'Sống' : p.mod ? 'Quản trò' : 'Chết'}</small>
    </div>)}
    <h3>{mine && !mine.alive ? 'Chat của hồn ma' : 'Trò chuyện'}</h3>
    {chat.slice(-8).map((m, i) => <div key={i}>{m.ghost && '👻 '}{m.wolf && '🐺 '}{face(m.id, 22)} <b>{m.name}:</b> {m.text}</div>)}
    <form onSubmit={e => { e.preventDefault(); socket.emit('chat', text); setText(''); }}>
      <input disabled={gag || hush} value={text} onChange={e => setText(e.target.value)} placeholder={room.phase === 'night' && mine?.alive && me?.role.startsWith('soi') && me.role !== 'soi_nguyen' ? 'Chat kín của bầy Sói' : gag ? 'Bạn đang bị câm' : hush ? 'Chờ bị cáo biện minh' : 'Nhập rồi nhấn Enter'} />
    </form>

  </>;
}

// thanh nổi giữa màn hình: đồng hồ, vai, và các nút không nhắm vào người cụ thể
export function Dock({ avatars, room, me, now, pick, sent, act, judge, poison, setPoison, onError }) {
  const mine = room.players.find(p => p.id === me?.id), nameOf = id => room.players.find(p => p.id === id)?.name;
  const skip = () => act({ type: 'skip' }), canJudge = mine?.alive && room.muted !== me.id && room.exile !== me.id;
  return <div className="dock card">
    <b>{PHASE[room.phase]} {room.day}</b> {room.phase === 'ended' ? <p>{WIN[room.winner]}</p> : <span className="code">{Math.max(0, Math.ceil((room.deadline - now) / 1000))}s</span>}
    {me && <div>Vai: <b>{ROLES[me.role].name}</b>{me.lover && `, người yêu: ${nameOf(me.lover)}`}{room.phase === 'night' && room.step && ` · ${ROLES[room.step].name} đang hành động`}</div>}
    {me?.turn && !sent.done && <div>Đến lượt bạn: bấm nút trên đầu nhân vật.{pick.length > 0 && ` Đã chọn ${pick.map(nameOf).join(', ')}.`}</div>}
    {me?.note && <div className="code">{me.note}</div>}
    {room.board && <div>Bảng gỗ: <b>{room.board}</b></div>}
    {room.extra && <div>{room.extra}</div>}
    {room.double && <div>Hôm nay treo cổ 2 người.</div>}
    {me?.turn && !sent.done && <div>
      {room.step === 'soi' && pick.length > 0 && <button className="go" onClick={() => act({ targets: pick })}>Chốt lựa chọn</button>}
      {me.role === 'phu_thuy' && <>{!me.used.poison && !sent.poison && <button className={poison ? 'on' : ''} onClick={() => setPoison(!poison)}>Dùng Bình Giết</button>}<button onClick={skip}>Bỏ qua</button></>}
      {me.role === 'gay_roi' && <><button onClick={() => act({ type: 'ring' })}>Rung chuông</button><button onClick={skip}>Xong lượt</button></>}
      {me.role === 'soi_trum' && room.step === 'soi' && !me.used.alpha && <button onClick={() => act({ type: 'alpha' })}>Hú: cắn thêm 1 người</button>}
      {me.role === 'muc_su' && <button onClick={skip}>Chưa ban phước</button>}
      {me.role === 'tho_san' && room.phase === 'night' && <button onClick={skip}>Bỏ qua</button>}
    </div>}
    {['chosen', 'defense', 'judge'].includes(room.phase) && room.accused.map(id => { const p = room.players.find(q => q.id === id); return p && <div key={'f' + id}><Ava src={avatars[id] || p.photo} name={p.name} color={colorsOf(room.players)[id]} size={56} /></div>; })}
    {room.phase === 'judge' && room.accused.map(id => <div key={id}>{nameOf(id)}
      {canJudge && [true, false].map(live => <button key={String(live)} className={room.judged[id]?.[me.id] === live ? 'on' : ''} onClick={() => judge(id, live)}>{live ? '🕊️ THA BỔNG (SỐNG)' : '🪢 TREO CỔ (CHẾT)'}</button>)}</div>)}
    {me?.role === 'quan_tro' && room.phase !== 'ended' && <div><button onClick={() => socket.emit('game:act', { type: 'pause' })}>Tạm dừng</button><button className="go" onClick={() => socket.emit('game:act', { type: 'next' })}>Chuyển bước</button></div>}
    {room.phase === 'ended' && room.winner === 'chan_doi' && <div className="tanner">🎆 Kẻ Chán Đời thắng! 🎆</div>}
    {room.phase === 'ended' && room.hostId === me?.id && <button className="go" onClick={() => socket.emit('game:start', r => onError(r.error || ''))}>Chơi ván mới</button>}
  </div>;
}
export function Chosen({ room, me }) {
  const mine = room.phase === 'chosen' && room.accused.includes(me?.id);
  useEffect(() => { if (mine) play('chosen'); }, [mine]);
  if (room.phase !== 'chosen') return null;
  if (!mine) return <div className="notice card" role="status">{room.accused.map(id => room.players.find(p => p.id === id)?.name).join(', ')} đang bị đưa ra giữa đống lửa</div>;
  return <div className="chosen" role="alert"><div className="splat" /><h1>BẠN LÀ NGƯỜI ĐƯỢC CHỌN</h1></div>;
}
