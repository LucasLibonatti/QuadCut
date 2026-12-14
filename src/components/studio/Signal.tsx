// Marcações do visor de entrada, independentes da mídia do usuário.
export default function Signal() {
  const bars = Array.from({ length: 111 }, (_, i) => {
    const x = 10 + i * 4;
    const peak = (at: number, span: number) => Math.exp(-(((x - at) / span) ** 2));
    const amplitude = 2 + (19 * peak(66, 24) + 13 * peak(132, 14) + 37 * peak(188, 17)
      + 56 * peak(221, 12) + 38 * peak(252, 19) + 18 * peak(293, 10)
      + 25 * peak(343, 20) + 12 * peak(399, 17)) * (0.36 + 0.64 * Math.abs(Math.cos(i * 8.7)));
    return <path key={i} d={`M${x} ${74 - amplitude} V${74 + amplitude}`} stroke={x > 165 && x < 295 ? "#D4FF33" : "#647084"} />;
  });
  return <svg className="signal" viewBox="0 0 460 148" fill="none" aria-hidden="true">
    <defs>
      <pattern id="grid" width="16" height="16" x="6" y="10" patternUnits="userSpaceOnUse">
        <path d="M0 16V0H16" stroke="#65708B" strokeOpacity=".19" />
      </pattern>
      <linearGradient id="masking">
        <stop stopColor="white" stopOpacity="0"/><stop offset=".28" stopColor="white"/>
        <stop offset=".72" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
      </linearGradient>
      <mask id="fade"><rect width="460" height="148" fill="url(#masking)"/></mask>
    </defs>
    <g mask="url(#fade)">
      <rect x="0" y="10" width="460" height="128" fill="url(#grid)" />
      <rect x="166" y="10" width="128" height="128" fill="#D4FF33" fillOpacity=".055"/>
      {Array.from({length:57}, (_, n) => <path key={n} d={`M${6+n*8} 10v${n%4===0?7:3}M${6+n*8} 138v-${n%4===0?7:3}`} stroke="#4A5364"/>)}
      <g strokeWidth="2.35" strokeLinecap="round">{bars}</g>
    </g>
    <path d="M166 26V10h16m96 0h16v16m0 96v16h-16m-96 0h-16v-16" stroke="#D4FF33" strokeWidth="2.5"/>
    <path d="M236 12v124" stroke="#FF5A36" strokeWidth="1.75"/>
    <path d="M231 5h10v7l-5 5-5-5z" fill="#FF5A36"/>
    <g fill="#ABB3C2" fontSize="11" letterSpacing="1"><text x="42" y="124">512×512</text><text x="418" y="124" textAnchor="end">20 FPS</text></g>
  </svg>;
}
