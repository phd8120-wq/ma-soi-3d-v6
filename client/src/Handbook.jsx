import { useState } from 'react';
import { ROLES } from '../../shared/roles.js';
import { GUIDE, GOAL, TEAMS } from './guide.js';
export default function Handbook({ onClose }) {
  const [q, setQ] = useState(''), [team, setTeam] = useState('');
  const list = Object.entries(ROLES).filter(([k, r]) => r.max > 0 && (!team || r.team === team) && (r.name + GUIDE[k][1]).toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="modal" role="dialog" aria-modal="true" aria-label="Sổ tay sinh tồn cho người mới" onClick={e => e.target === e.currentTarget && onClose()} onKeyDown={e => e.key === 'Escape' && onClose()}><div className="card sheet">
    <div className="row"><h2>Sổ tay sinh tồn cho người mới</h2><button onClick={onClose}>Đóng</button></div>
    <p>Đêm: các vai hành động. Ngày: thảo luận, bỏ phiếu, rồi biểu quyết treo hoặc tha. Điểm dương lợi cho Dân, âm lợi cho Sói.</p>
    <input autoFocus placeholder="Tìm vai trò hoặc chức năng" value={q} onChange={e => setQ(e.target.value)} />
    <div className="tabs">{[['', 'Tất cả'], ...Object.entries(TEAMS)].map(([k, v]) => <button key={k} className={team === k ? 'on' : ''} onClick={() => setTeam(k)}>{v}</button>)}</div>
    <div className="grid wide">{list.map(([k, r]) => <article className={'role ' + r.team} key={k}>
      <h3>{GUIDE[k][0]} {r.name} <small>{r.pt > 0 && '+'}{r.pt} điểm</small></h3>
      <p><b>Thắng:</b> {GOAL[k] || GOAL[r.team]}</p><p><b>Chức năng:</b> {GUIDE[k][1]}</p><p><b>Mẹo:</b> {GUIDE[k][2]}</p>
    </article>)}</div>
    {!list.length && <p>Không có vai nào khớp. Hãy thử từ khác.</p>}
  </div></div>;
}
