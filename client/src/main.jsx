import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Village from './Village.jsx';
import Lobby from './Lobby.jsx';
import Hud from './Hud.jsx';
import { socket, profile } from './socket.js';
import { auth, loginGoogle, watchUser } from './firebase.js';
import './styles.css';

const demo = Array.from({ length: 10 }, (_, i) => ({ id: 'd' + i, name: 'Nhà ' + (i + 1) }));

function App() {
  const [user, setUser] = useState(null), [name, setName] = useState('');
  const [code, setCode] = useState(new URLSearchParams(location.search).get('room') || '');
  const [room, setRoom] = useState(null), [me, setMe] = useState(null);
  const [myId, setMyId] = useState(null);
  const [error, setError] = useState(''), [now, setNow] = useState(Date.now());

  const [fx, setFx] = useState([]), [chat, setChat] = useState([]), [pick, setPick] = useState([]);

  useEffect(() => {
    socket.on('game:fx', e => setFx(l => [...l, { ...e, at: performance.now(), key: Math.random() }]));
    socket.on('chat', m => setChat(l => [...l.slice(-40), m]));
    let joined = null;
    socket.on('room:state', s => { joined = s.code; setRoom({ ...s, deadline: Date.now() + s.msLeft }); if (s.phase === 'lobby') setMe(null); });
    socket.on('game:me', setMe);
    socket.on('connect', () => { setError(''); if (joined) socket.emit('room:join', joined, r => r.error && setError(r.error)); });
    // socket.active = đang tự thử lại (vd. Render đang khởi động); false = server từ chối
    socket.on('connect_error', err => setError(socket.active ? 'Đang kết nối máy chủ, có thể mất khoảng 1 phút…' : err.message));
    const t = setInterval(() => setNow(Date.now()), 500), off = watchUser(setUser);
    return () => { socket.removeAllListeners(); clearInterval(t); off(); };
  }, []);

  const go = (event, ...args) => {
    profile.name = user?.displayName || name.trim();
    if (!profile.name) return setError('Hãy nhập tên hoặc đăng nhập Google.');
    setError('');
    if (!socket.connected) socket.connect();
    socket.emit(event, ...args, r => { setError(r.error || ''); if (r.id) setMyId(r.id); });
  };
  const night = room?.phase === 'night';
  useEffect(() => {
    setPick([]);
    // giữ dấu soi của Tiên Tri, xóa hiệu ứng đêm cũ
    if (!night) setFx(l => l.filter(e => e.kind === 'seer' || e.kind === 'shoot'));
    if (room?.phase === 'lobby') { setFx([]); setChat([]); }
  }, [room?.phase, room?.step]);

  function choose(id) {
    if (!id || !me) return;
    if (room.phase === 'vote') return socket.emit('game:vote', id);
    if (!me.turn) return;
    if (room.phase === 'night' && me.role === 'phu_thuy') return socket.emit('game:act', { type: 'poison', target: id });
    const need = room.phase !== 'night' ? 1 : room.step === 'soi' ? me.bites : ['cupid', 'thoi_sao'].includes(me.role) ? 2 : 1;
    const next = [...new Set([...pick, id])];
    if (next.length < need) return setPick(next);
    socket.emit('game:act', room.step === 'soi' && room.phase === 'night' ? { targets: next } : { target: next[0], target2: next[1] });
    setPick([]);
  }

  return <>
    <Village players={room?.players ?? demo} night={night} me={me} room={room} fx={fx} onPick={choose} />
    <aside>
      {!room && <>
        <h1>Ma Sói Online 3D</h1>
        {user ? <p>Xin chào {user.displayName}</p> : <>
          {auth && <button onClick={() => loginGoogle().catch(() => setError('Đăng nhập Google chưa thành công.'))}>Đăng nhập bằng Google</button>}
          <input placeholder="Tên chơi khách" maxLength={18} value={name} onChange={e => setName(e.target.value)} /></>}
        <button className="go" onClick={() => go('room:create')}>Tạo phòng</button>
        <input placeholder="Mã phòng 6 ký tự" maxLength={6} value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
        <button disabled={code.length !== 6} onClick={() => go('room:join', code)}>Vào phòng</button>
      </>}
      {room?.phase === 'lobby' && <Lobby room={room} isHost={room.hostId === myId} onError={setError} />}
      {room && room.phase !== 'lobby' && <Hud room={room} me={me} now={now} pick={pick} chat={chat} choose={choose} onError={setError} />}
      {error && <p role="alert">{error}</p>}
    </aside>
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
