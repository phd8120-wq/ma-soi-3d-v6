// nửa trái của đầu sói; nửa phải được lật đối xứng
function Half() {
  return <g>
    <path d="M100 58 74 52 46 14 42 66 28 96 44 98 22 128 50 124 40 150 66 146 68 172 84 174 100 186Z" fill="url(#fur)" stroke="#08080a" strokeWidth="2" strokeLinejoin="round" />
    <path d="M49 28 53 66 71 56Z" fill="#450a0a" />
    <path d="M100 58 86 90 100 128Z" fill="#6b6b76" />
    <path d="M44 98 74 110 66 146 50 124Z" fill="#26262d" />
    <path d="M100 100 84 108 70 132 78 150 100 142Z" fill="#7c7c86" />
    <path d="M52 78 93 101 90 108 55 93Z" fill="#08080a" />
    <path d="M59 92 88 106Q73 115 63 103Z" fill="#ff1f1f" filter="url(#glow)" />
    <ellipse cx="75" cy="103" rx="1.8" ry="5" fill="#1a0000" />
    <path d="M100 124 87 128Q89 138 100 141Z" fill="#050505" />
    <path d="M100 144 78 150 72 146 80 168 100 175Z" fill="#2a0404" />
    <path d="M79 149 83 167 88 147ZM90 147 93 154 95 146ZM96 145 98 151 100 145ZM82 169 87 155 91 172ZM93 173 96 165 99 174Z" fill="#f5f1e6" />
  </g>;
}
const drips = [[62, 182, 18], [96, 190, 22], [134, 184, 12]];
export default function Logo() {
  return <svg className="logo" viewBox="0 0 200 228" role="img" aria-label="Đầu sói Làng Sói">
    <defs>
      <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#55555f" /><stop offset="1" stopColor="#141419" /></linearGradient>
      <filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#ff0000" /></filter>
    </defs>
    <circle cx="100" cy="100" r="92" fill="#0b0809" stroke="#7f1d1d" strokeWidth="5" />
    <circle cx="100" cy="100" r="85" fill="none" stroke="#dc2626" strokeWidth="1" strokeDasharray="34 7 3 11 58 5" opacity=".6" />
    <Half /><g transform="matrix(-1 0 0 1 200 0)"><Half /></g>
    <path d="M112 66Q128 98 146 130M124 66Q142 94 157 122M137 70 164 112" fill="none" stroke="#b91c1c" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M30 159A92 92 0 0 0 170 159" fill="none" stroke="#7f1d1d" strokeWidth="8" strokeLinecap="round" />
    {drips.map(([x, y, h]) => <g key={x} fill="#7f1d1d"><rect x={x - 2.5} y={y} width="5" height={h} rx="2.5" /><circle cx={x} cy={y + h} r="4.5" /></g>)}
    <ellipse className="drop" cx="96" cy="217" rx="2.5" ry="4" fill="#991b1b" />
  </svg>;
}
