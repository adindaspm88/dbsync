// Selisih = Dinas - BPS, dalam persen terhadap BPS. Ubah ambang (persen) di sini bila ada patokan lain.
export const AMBANG = { sesuai: 2, cek: 5 };
export const WARNA_STATUS = { sesuai: "#16a34a", cek: "#eab308", besar: "#dc2626", kosong: "#94a3b8" };
export const fmtPct = (p) => `${p >= 0 ? "+" : "−"}${Math.abs(p).toFixed(1).replace(".", ",")}%`;

export function statusSelisih(bps, dinas) {
  const b = Number(bps) || 0, d = Number(dinas) || 0;
  if (b <= 0 && d <= 0) return { kode: "kosong", kurang: "keduanya", teks: "Belum ada data" };
  if (d <= 0) return { kode: "kosong", kurang: "dinas", teks: "Dinas belum lapor" };
  if (b <= 0) return { kode: "kosong", kurang: "bps", teks: "BPS belum ada" };
  const pct = ((d - b) / b) * 100, a = Math.abs(pct);
  const kode = a <= AMBANG.sesuai ? "sesuai" : a <= AMBANG.cek ? "cek" : "besar";
  const teks = { sesuai: `Sesuai (sampai ${AMBANG.sesuai}%)`, cek: `Perlu dicek (${AMBANG.sesuai}–${AMBANG.cek}%)`, besar: `Selisih besar (lebih dari ${AMBANG.cek}%)` }[kode];
  return { kode, pct, gap: d - b, teks };
}
