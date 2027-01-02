import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Village from './Village.jsx';
import Lobby from './Lobby.jsx';
import Hud, { Dock, Chosen } from './Hud.jsx';
import { socket, profile } from './socket.js';
import { auth, loginGoogle, watchUser } from './firebase.js';
import Handbook from './Handbook.jsx';
import Logo from './Logo.jsx';
import SoundControl from './SoundControl.jsx';
import { play, drumRoll, setMode } from './sound.js';
import Backdrop from './Backdrop.jsx';
import Identity from './Identity.jsx';
import { getLook, saveLook } from './look.js';
import './styles.css';

function App() {
  const [user, setUser] = useState(null), [name, setName] = useState('');
  const [code, setCode] = useState(new URLSearchParams(location.search).get('room') || '');
  const [room, setRoom] = useState(null), [me, setMe] = useState(null);
  const [myId, setMyId] = useState(null);
  const [error, setError] = useState(''), [now, setNow] = useState(Date.now());

  const [fx, setFx] = useState([]), [chat, setChat] = useState([]), [pick, setPick] = useState([]);
  const [sent, setSent] = useState({}), [myVote, setVote] = useState(null), [myJudge, setJudge] = useState({}), [poison, setPoison] = useState(false);
  const [online, setOnline] = useState(false), [book, setBook] = useState(false);
  const [look, setLook] = useState(getLook), [avatars, setAvatars] = useState({}), lookTimer = useRef();
  const sendLook = () => socket.emit('look', getLook(), r => r?.error && setError(r.error));
  // lưu ngay trên máy; chờ người chơi ngừng kéo bảng màu rồi mới gửi lên server
  const changeLook = patch => { setLook(saveLook(patch)); clearTimeout(lookTimer.current); if (room) lookTimer.current = setTimeout(sendLook, 250); };

  useEffect(() => {
    socket.on('game:fx', e => setFx(l => {
      const mine = f => f.local && f.from === e.from && f.kind === e.kind;
      // server xác nhận hành động đã chạy sẵn: chỉ bổ sung kết quả, không chạy lại
      if (l.some(f => mine(f) && f.to === e.to)) return l.map(f => mine(f) && f.to === e.to ? { ...f, ...e, local: false } : f);
      return [...l.filter(f => !mine(f)), { ...e, at: performance.now(), key: Math.random() }];
    }));
    socket.on('disconnect', () => setOnline(false));
    socket.on('chat', m => setChat(l => [...l.slice(-40), m]));
    let joined = null, last = null;
    socket.on('room:state', s => { joined = s.code; if (last === 'ended' && s.phase !== 'ended') setFx(l => l.filter(f => performance.now() - f.at < 1500)); last = s.phase; setRoom({ ...s, deadline: Date.now() + s.msLeft }); if (s.phase === 'lobby') setMe(null); });
    socket.on('game:me', setMe);
    socket.on('avatars', setAvatars);
    socket.on('avatar', ({ id, data }) => setAvatars(a => ({ ...a, [id]: data })));
    socket.on('connect', () => { setOnline(true); setError(''); if (!joined) return; sendLook(); socket.emit('room:join', joined, r => r.error && setError(r.error)); });
    // socket.active = đang tự thử lại (vd. Render đang khởi động); false = server từ chối
    socket.on('connect_error', err => setError(socket.active ? 'Đang kết nối máy chủ, có thể mất khoảng 1 phút…' : err.message));
    const t = setInterval(() => setNow(Date.now()), 500), off = watchUser(setUser);
    socket.connect();
    return () => { socket.removeAllListeners(); socket.disconnect(); clearInterval(t); off(); };
  }, []);

  const go = (event, ...args) => {
    profile.name = user?.displayName || name.trim();
    if (!profile.name) return setError('Hãy nhập danh tính nạn nhân hoặc đăng nhập Google.');
    setError('');
    if (socket.connected && !!user !== !!profile.google) socket.disconnect();
    socket.connect();
    socket.emit('profile', profile.name);
    sendLook();
    socket.emit(event, ...args, r => { setError(r.error || ''); if (r.id) setMyId(r.id); });
  };
  const night = room?.phase === 'night', stage = room?.phase;
  useEffect(() => {
    setMode(stage === 'night' ? 'night' : !stage || stage === 'lobby' || stage === 'ended' ? 'lobby' : 'day');
    if (stage === 'night') play('wolfHowl');
    if (stage === 'day') play('roosterCrow');
    if (stage === 'verdict' && room.lynched?.length) play('gavel');
    if (stage === 'ended') play(['soi', 'soi_don'].includes(room.winner) ? 'wolfWin' : 'fanfare');
    if (stage !== 'vote') return;
    let stop;
    const t = setTimeout(() => stop = drumRoll(Math.min(5, (room.deadline - Date.now()) / 1000)), Math.max(0, room.deadline - Date.now() - 5000));
    return () => { clearTimeout(t); stop?.(); };
  }, [stage]);
  useEffect(() => {
    setPick([]); setSent({}); setVote(null); setJudge({}); setPoison(false);
    // giữ dấu soi của Tiên Tri, xóa hiệu ứng đêm cũ
    if (!night) setFx(l => l.filter(e => ['seer', 'shoot', 'soul', 'inherit'].includes(e.kind)));
    if (room?.phase === 'lobby') { setFx([]); setChat([]); }
  }, [room?.phase, room?.step]);

  const KIND = { bao_ve: 'guard', tien_tri: 'seer', phap_su_soi: 'sorc', ba_dong: 'seer', tham_tu: 'pi', phap_su_cam: 'mute', thoi_sao: 'pipe', tho_san: 'shoot', muc_su: 'bless', ba_gia: 'hag', xui_giuc: 'incite', hao_quang: 'aura', ma_ca_rong: 'drain', nhan_ban: 'mirror', giao_chu: 'cult', cupid: 'cupid' };
  // chạy hiệu ứng và khóa nút ngay, gửi server song song
  function act(a) {
    const to = a.targets?.[0] ?? a.target ?? me.id;
    const kind = a.type === 'skip' ? null : a.type === 'ring' ? 'bell' : a.type || (room.phase === 'hunter' ? 'shoot' : KIND[room.step]);
    if (kind) setFx(l => [...l, { kind, from: me.id, to, to2: a.target2, orb: room.step === 'tien_tri', local: true, at: performance.now(), key: Math.random() }]);
    setSent(s => ({ ...s, [['save', 'poison', 'alpha'].includes(a.type) ? a.type : 'done']: true }));
    setPick([]);
    socket.emit('game:act', a);
  }
  function choose(id) {
    const t = room?.players.find(p => p.id === id), mine = room?.players.find(p => p.id === me?.id);
    if (!t || !me || (['vote', 'chosen', 'defense', 'judge'].includes(room.phase) && room.muted === me.id)) return;
    const save = () => !me.used.save && !sent.save && me.victims.includes(id) && act({ type: 'save', target: id });
    if (room.phase === 'vote') {
      if (!mine.alive || !t.alive || (id === me.id && me.role === 'ngo')) return;
      play('click'); setVote(id); return socket.emit('game:vote', id);
    }
    if (!me.turn || sent.done) return;
    const night = room.phase === 'night';
    if (night && me.role === 'ba_dong' ? t.alive : !t.alive) return;
    if (night && ((room.step === 'soi' && me.mates.includes(id)) || id === me.blocked || (['nhan_ban', 'thoi_sao', 'tho_san', 'con_do'].includes(me.role) && id === me.id) || ['phan_boi', 'gay_roi'].includes(me.role))) return;
    if (night && ['ma_ca_rong'].includes(me.role) && me.mates.includes(id)) return;
    if (night && me.role === 'phu_thuy') return poison && !me.used.poison && !sent.poison ? act({ type: 'poison', target: id }) : save();
    play('click');
    const need = !night ? 1 : room.step === 'soi' ? me.bites : ['cupid', 'thoi_sao', 'con_do'].includes(me.role) ? 2 : 1;
    const next = [...new Set([...pick, id])];
    if (next.length < need) return setPick(next);
    act(night && room.step === 'soi' ? { targets: next } : { target: next[0], target2: next[1] });
  }
  // nút trên đầu nhân vật: trả về nhãn nếu người này là mục tiêu hợp lệ
  function mark(id) {
    const t = room?.players.find(p => p.id === id), mine = room?.players.find(p => p.id === me?.id);
    if (!t || !mine || t.mod) return null;
    const self = id === me.id;
    if (room.phase === 'vote') return mine.alive && t.alive && room.muted !== me.id && room.exile !== me.id && room.exile !== id && !(self && me.role === 'ngo') ? (myVote === id ? '✔ ĐÃ BẦU' : '⚖️ CHỌN') : null;
    const night = room.phase === 'night';
    if (!me.turn || sent.done || (!night && room.phase !== 'hunter')) return null;
    if (night && me.role === 'ba_dong' ? t.alive : !t.alive) return null;
    if (night && ((room.step === 'soi' && me.mates.includes(id)) || id === me.blocked || ['phan_boi', 'gay_roi'].includes(me.role) || (self && ['nhan_ban', 'thoi_sao', 'tho_san', 'con_do'].includes(me.role)) || (me.role === 'ma_ca_rong' && me.mates.includes(id)))) return null;
    if (night && me.role === 'phu_thuy') return poison && !me.used.poison && !sent.poison ? '☠️ CHỌN' : !me.used.save && !sent.save && me.victims.includes(id) ? '🧪 CỨU' : null;
    if (pick.includes(id)) return '✔ ĐÃ CHỌN';
    return ({ bao_ve: '🛡️', tien_tri: '🔮', soi: '🐺', phap_su_cam: '🤐', cupid: '💘', thoi_sao: '🎵' }[room.step] || (room.phase === 'hunter' ? '🎯' : '👆')) + ' CHỌN';
  }
  function judge(target, live) {
    play('click');
    setJudge(j => ({ ...j, [target]: live }));
    socket.emit('game:judge', { target, live });
  }
  // lá phiếu của mình hiện ngay, trước khi server trả về
  const view = room && me ? { ...room, votes: myVote ? { ...room.votes, [me.id]: myVote } : room.votes,
    judged: Object.fromEntries((room.accused || []).map(id => [id, { ...room.judged?.[id], ...(id in myJudge && { [me.id]: myJudge[id] }) }])) } : room;

  return <>
    {!room || room.phase === 'lobby' ? <Backdrop /> : <Village players={room.players} avatars={avatars} night={night} me={me} room={view} fx={fx} onPick={choose} mark={mark} />}
    <nav><SoundControl /><button onClick={() => setBook(true)}>Sổ tay sinh tồn cho người mới</button><span className={online ? 'dot ok' : 'dot'} role="status" title={online ? 'Đã kết nối' : 'Đang kết nối'} aria-label={online ? 'Đã kết nối' : 'Đang kết nối'} /></nav>
    {room && room.phase !== 'lobby' && <><Dock avatars={avatars} room={view} me={me} now={now} pick={pick} sent={sent} act={act} judge={judge} poison={poison} setPoison={setPoison} onError={setError} />
      <Chosen room={view} me={me} /></>}
    {book && <Handbook onClose={() => setBook(false)} />}
    <aside className={!room || room.phase === 'lobby' ? 'full' : 'hud'}>
      {!room && <div className="home card">
        <Logo /><h1 className="brand">LÀNG SÓI</h1>
        <div className="drips" aria-hidden="true">{[14, 26, 10, 20, 30, 12].map((h, i) => <i key={i} style={{ '--h': h + 'px', '--d': i * -0.7 + 's' }} />)}</div>
        {!user && <>
          {auth && <button className="google" onClick={() => loginGoogle().catch(() => setError('Đăng nhập Google chưa thành công.'))}><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>Đăng nhập với Google</button>}
        </>}
        <Identity look={look} onChange={changeLook} photo={user?.photoURL}>
          {user ? <p>Xin chào {user.displayName}</p> : <input placeholder="Danh tính nạn nhân" aria-label="Danh tính nạn nhân" maxLength={18} value={name} onChange={e => setName(e.target.value)} />}
        </Identity>
        <button className="go" onClick={() => go('room:create')}>Bắt đầu sinh tồn</button>
        <input placeholder="Chọn nơi sinh tồn" title="Mã phòng 6 ký tự" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
        <button disabled={code.length !== 6} onClick={() => go('room:join', code)}>Tham gia sinh tồn</button>
      </div>}
      {room?.phase === 'lobby' && <Lobby room={room} isHost={room.hostId === myId} myId={myId} look={look} onLook={changeLook} avatars={avatars} onError={setError} />}
      {room && room.phase !== 'lobby' && <Hud room={view} me={me} chat={chat} avatars={avatars} />}
      {error && <p role="alert">{error}</p>}
    </aside>
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
