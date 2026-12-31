import { useState } from 'react';
import { ROLES } from '../../shared/roles.js';
import { socket } from './socket.js';
const PHASE = { night: 'Đêm', day: 'Thảo luận ngày', vote: 'Bỏ phiếu ngày', verdict: 'Phán quyết ngày', judge: 'Biểu quyết sống chết, ngày', hunter: 'Thợ Săn ra tay, ngày', ended: 'Kết thúc ngày' };
const WIN = { hoa: 'Không còn ai sống sót',  dan: 'Phe Dân thắng', soi: 'Phe Sói thắng', chan_doi: 'Kẻ Chán Đời thắng', cap_doi: 'Cặp đôi thắng', thoi_sao: 'Kẻ Thổi Sáo thắng', soi_don: 'Sói Đơn Độc thắng', giao_chu: 'Giáo Chủ thắng' };
export default function Hud({ room, me, now, pick, chat, choose, sent, act, judge, myVote, onError }) {
  const [text, setText] = useState('');
  const mine = room.players.find(p => p.id === me?.id), nameOf = id => room.players.find(p => p.id === id)?.name;
  const canPick = (room.phase === 'vote' && mine?.alive) || (me?.turn && !sent.done);
  return <>
    <h2>{PHASE[room.phase]} {room.day}</h2>
    {room.phase === 'ended' ? <p>{WIN[room.winner]}</p> : <p className="clock">{Math.max(0, Math.ceil((room.deadline - now) / 1000))}s</p>}
    {room.phase === 'night' && room.step && <p>{ROLES[room.step].name} đang hành động</p>}
    {me && <p>Vai của bạn: <b>{ROLES[me.role].name}</b>{me.lover && `, người yêu: ${nameOf(me.lover)}`}</p>}
    {sent.done && <p>Đã gửi lựa chọn.</p>}
    {me?.turn && !sent.done && <p>Đến lượt bạn: bấm vào nhà, nhân vật hoặc tên bên dưới.{pick.length > 0 && ` Đã chọn ${pick.map(nameOf).join(', ')}.`}</p>}
    {room.double && <p>Hôm nay dân làng treo cổ 2 người.</p>}
    {me?.turn && !sent.done && <>
      {room.step === 'soi' && pick.length > 0 && <button className="go" onClick={() => act({ targets: pick })}>Chốt lựa chọn</button>}
      {me.role === 'phu_thuy' && !me.used.save && !sent.save && me.victims.map(v => <button key={v} onClick={() => act({ type: 'save', target: v })}>Cứu {nameOf(v)}</button>)}
      {me.role === 'gay_roi' && <button onClick={() => act({ type: 'ring' })}>Rung chuông</button>}
      {['phu_thuy', 'gay_roi'].includes(me.role) && <button onClick={() => act({ type: 'skip' })}>Xong lượt</button>}
    </>}
    {room.phase === 'judge' && room.accused.map(id => <div className="row" key={id}>
      <span>{nameOf(id)}{me?.id in (room.judged[id] || {}) && (room.judged[id][me.id] ? ': bạn chọn tha' : ': bạn chọn treo cổ')}</span>
      {mine?.alive && [false, true].map(live => <button key={String(live)} className={room.judged[id]?.[me.id] === live ? 'on' : ''} onClick={() => judge(id, live)}>{live ? 'Tha' : 'Treo cổ'}</button>)}
    </div>)}
    {room.players.map(p => <div className="row" key={p.id}>
      <span className={p.alive ? '' : 'dead'}>{p.name}{p.role && `: ${ROLES[p.role].name}`}</span>
      {canPick && p.id !== me.blocked && (room.step === 'ba_dong' && me.role === 'ba_dong' ? !p.alive : p.alive) && <button className={pick.includes(p.id) || myVote === p.id ? 'on' : ''} disabled={myVote === p.id} onClick={() => choose(p.id)}>{myVote === p.id ? 'Đã bầu' : room.phase === 'vote' ? 'Bầu' : pick.includes(p.id) ? 'Đã chọn' : 'Chọn'}</button>}
    </div>)}
    <h3>{mine && !mine.alive ? 'Chat của hồn ma' : 'Trò chuyện'}</h3>
    {chat.slice(-8).map((m, i) => <div key={i}>{m.ghost && '👻 '}<b>{m.name}:</b> {m.text}</div>)}
    <form onSubmit={e => { e.preventDefault(); socket.emit('chat', text); setText(''); }}>
      <input value={text} onChange={e => setText(e.target.value)} placeholder={room.muted === me?.id ? 'Bạn đang bị câm' : 'Nhập rồi nhấn Enter'} />
    </form>
    {room.phase === 'ended' && room.hostId === me?.id && <button className="go" onClick={() => socket.emit('game:start', r => onError(r.error || ''))}>Chơi ván mới</button>}
  </>;
}
