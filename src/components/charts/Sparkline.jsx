// Garis tren mini (tanpa pustaka grafik); nilai kosong dilewati. Warna mengikuti warna teks induk.
export default function Sparkline({ data, label }) {
  const v = data.filter((x) => x != null);
  if (v.length < 2) return null;
  const W = 120, H = 32, min = Math.min(...v), r = Math.max(...v) - min || 1;
  const pts = data.map((y, i) => (y == null ? null : [((i / (data.length - 1)) * W).toFixed(1), (H - 3 - ((y - min) / r) * (H - 8)).toFixed(1)])).filter(Boolean);
  const garis = pts.map((p) => p.join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-8 w-full" role="img" aria-label={label}>
      <polygon points={`${pts[0][0]},${H} ${garis} ${pts[pts.length - 1][0]},${H}`} fill="currentColor" opacity="0.12" />
      <polyline points={garis} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
