import { useState } from 'react';
import { ROLES } from '../../shared/roles.js';
import { socket } from './socket.js';
import { Ava } from './Identity.jsx';
import { colorsOf } from './look.js';
const PHASE = { night: 'Đêm', day: 'Thảo luận ngày', vote: 'Bỏ phiếu ngày', chosen: 'Người bị cáo buộc', defense: 'Biện minh', judge: 'Biểu quyết sống chết', verdict: 'Phán quyết', hunter: 'Thợ Săn ra tay', ended: 'Kết thúc ván' };
const WIN = { hoa: 'Không còn ai sống sót',  dan: 'Phe Dân thắng', soi: 'Phe Sói thắng', chan_doi: 'Kẻ Chán Đời thắng', cap_doi: 'Cặp đôi thắng', thoi_sao: 'Kẻ Thổi Sáo thắng', soi_don: 'Sói Đơn Độc thắng', giao_chu: 'Giáo Chủ thắng', ma_ca_rong: 'Ma Cà Rồng thắng' };
export default function Hud({ room, me, avatars, now, pick, chat, choose, sent, act, judge, myVote, poison, setPoison, onError }) {
  const [text, setText] = useState('');
  const find = id => room.players.find(p => p.id === id), colors = colorsOf(room.players);
  const mine = find(me?.id), nameOf = id => find(id)?.name;
  const ava = (id, size) => <Ava src={avatars[id] || find(id)?.photo} name={nameOf(id)} color={colors[id]} size={size} />;
  const gag = (room.muted === me?.id && !['night', 'hunter', 'lobby', 'ended'].includes(room.phase)) || (room.phase === 'defense' && !room.accused?.includes(me?.id));
  const canPick = (room.phase === 'vote' && mine?.alive && !gag) || (me?.turn && !sent.done && (me.role !== 'phu_thuy' || room.phase !== 'night' || poison));
  const skip = () => act({ type: 'skip' });
  return <>
    <h2>{PHASE[room.phase]} {room.day}</h2>
    {room.phase === 'ended' ? <p>{WIN[room.winner]}</p> : <p className="clock">{Math.max(0, Math.ceil((room.deadline - now) / 1000))}s</p>}
    {room.phase === 'night' && room.step && <p>{ROLES[room.step].name} đang hành động</p>}
    {room.phase === 'chosen' && <p className="phase-note">Đã chọn người bị cáo buộc: {room.accused.map(nameOf).join(', ')}. Chuẩn bị phần biện minh.</p>}
    {room.phase === 'defense' && <div className="phase-note defense-note">
      <b>Thời gian biện minh</b>
      <p>{room.accused.includes(me?.id) ? 'Bạn đang bị cáo buộc. Hãy trình bày để thuyết phục dân làng.' : 'Người bị cáo buộc đang trình bày: ' + room.accused.map(nameOf).join(', ')}</p>
    </div>}
    {room.phase === 'judge' && <p className="phase-note">Hãy chọn Tha hoặc Treo cổ cho từng người bị cáo buộc.</p>}
    {me && <p>Vai của bạn: <b>{ROLES[me.role].name}</b>{me.lover && `, người yêu: ${nameOf(me.lover)}`}</p>}
    {sent.done && <p>Đã gửi lựa chọn.</p>}
    {me?.turn && !sent.done && <p>Đến lượt bạn: bấm vào nhà, nhân vật hoặc tên bên dưới.{pick.length > 0 && ` Đã chọn ${pick.map(nameOf).join(', ')}.`}</p>}
    {me?.note && <p className="code">{me.note}</p>}
    {room.board && <p>Bảng gỗ: <b>{room.board}</b></p>}
    {room.extra && <p>{room.extra}</p>}
    {me?.turn && me.role === 'muc_su' && !sent.done && <button onClick={skip}>Chưa ban phước</button>}
    {me?.role === 'quan_tro' && room.phase !== 'ended' && <><button onClick={() => socket.emit('game:act', { type: 'pause' })}>Tạm dừng</button><button className="go" onClick={() => socket.emit('game:act', { type: 'next' })}>Chuyển bước</button></>}
    {room.double && <p>Hôm nay dân làng treo cổ 2 người.</p>}
    {me?.turn && !sent.done && <>
      {room.step === 'soi' && pick.length > 0 && <button className="go" onClick={() => act({ targets: pick })}>Chốt lựa chọn</button>}
      {me.role === 'phu_thuy' && <>
        {!me.used.save && !sent.save && (me.victims.length ? me.victims.map(v => <button key={v} onClick={() => act({ type: 'save', target: v })}>Dùng Bình Cứu: {nameOf(v)}</button>) : <button disabled>Dùng Bình Cứu (không ai bị cắn)</button>)}
        {!me.used.poison && !sent.poison && <button className={poison ? 'on' : ''} onClick={() => setPoison(!poison)}>Dùng Bình Giết</button>}
        <button onClick={skip}>Bỏ qua không dùng</button></>}
      {me.role === 'gay_roi' && <><button onClick={() => act({ type: 'ring' })}>Rung chuông</button><button onClick={skip}>Xong lượt</button></>}
      {me.role === 'soi_trum' && room.step === 'soi' && !me.used.alpha && <button className="go" onClick={() => act({ type: 'alpha' })}>Hú: cắn thêm 1 người</button>}
      {me.role === 'tho_san' && room.phase === 'night' && <button onClick={skip}>Bỏ qua</button>}
    </>}
    {room.phase === 'judge' && room.accused.map(id => <div className="row judge" key={id}>
      {ava(id, 48)}
      <span>{nameOf(id)}{me?.id in (room.judged[id] || {}) && (room.judged[id][me.id] ? ': bạn chọn tha' : ': bạn chọn treo cổ')}</span>
      {mine?.alive && !gag && [false, true].map(live => <button key={String(live)} className={room.judged[id]?.[me.id] === live ? 'on' : ''} onClick={() => judge(id, live)}>{live ? 'Tha' : 'Treo cổ'}</button>)}
    </div>)}
    {room.players.map(p => <div className="row" key={p.id}>
      {ava(p.id)}
      <span className={p.alive ? '' : 'dead'}>{p.name}{p.role && `: ${ROLES[p.role].name}`}</span>
      {canPick && p.id !== me.blocked && (room.step === 'ba_dong' && me.role === 'ba_dong' ? !p.alive : p.alive) && <button className={pick.includes(p.id) || myVote === p.id ? 'on' : ''} disabled={myVote === p.id} onClick={() => choose(p.id)}>{myVote === p.id ? 'Đã bầu' : room.phase === 'vote' ? 'Bầu' : pick.includes(p.id) ? 'Đã chọn' : 'Chọn'}</button>}
    </div>)}
    {room.phase === 'ended' && room.winner === 'chan_doi' && <div className="tanner">🎆 Kẻ Chán Đời thắng! 🎆</div>}
    <h3>{mine && !mine.alive ? 'Chat của hồn ma' : 'Trò chuyện'}</h3>
    {chat.slice(-8).map((m, i) => <div className="say" key={i}>{find(m.id) ? ava(m.id, 22) : <Ava name={m.name} size={22} />}<p>{m.ghost && '👻 '}{m.wolf && '🐺 '}<b>{m.name}:</b> {m.text}</p></div>)}
    <form onSubmit={e => { e.preventDefault(); socket.emit('chat', text); setText(''); }}>
      <input disabled={gag} value={text} onChange={e => setText(e.target.value)} placeholder={room.phase === 'defense' && !room.accused?.includes(me?.id) ? 'Đang nghe phần biện minh' : room.phase === 'defense' ? 'Bạn đang biện minh cho mình…' : room.phase === 'night' && mine?.alive && me?.role.startsWith('soi') && me.role !== 'soi_nguyen' ? 'Chat kín của bầy Sói' : room.muted === me?.id ? 'Bạn đang bị câm' : 'Nhập rồi nhấn Enter'} />
    </form>
    {room.phase === 'ended' && room.hostId === me?.id && <button className="go" onClick={() => socket.emit('game:start', r => onError(r.error || ''))}>Chơi ván mới</button>}
  </>;
}
