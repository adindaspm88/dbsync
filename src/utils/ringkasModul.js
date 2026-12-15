// Angka sorotan untuk kartu modul di halaman depan.
const GABUNGAN = new Set(["CBB", "JMR"]); // jumlah dari jenis di bawahnya; jangan dihitung dua kali
const BULAN_PANJANG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? "–" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: d }).format(v));
export const ringkas = (v) => (Math.abs(v) >= 1e6 ? `${fmt(v / 1e6, 1)} jt` : Math.abs(v) >= 1e3 ? `${fmt(v / 1e3, 1)} rb` : fmt(v, 0));
const pct = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// rows: hasil /modules/PAD/dashboard (jumlah kabupaten/kota per variabel dan periode)
export function ringkasPadi(rows) {
  const bln = rows.filter((r) => r.jenis_periode === "bulanan");
  const prd = bln.filter((r) => r.kode === "PRD_PADI" && Number(r.total_bps) > 0).sort((a, b) => b.periode_id - a.periode_id)[0];
  if (!prd) return null;
  const lp = bln.find((r) => r.kode === "LP_PADI" && r.periode_id === prd.periode_id);
  const lpNilai = Number(lp?.total_bps || 0);
  const dinasLp = Number(lp?.total_dinas || 0) > 0;
  const dinas = Number(prd.total_dinas), selisih = dinas > 0 ? ((Number(prd.total_bps) - dinas) / dinas) * 100 : null;
  const seri = bln.filter((r) => r.kode === "PRD_PADI" && r.periode_id <= prd.periode_id).sort((a, b) => a.periode_id - b.periode_id).slice(-12).map((r) => Number(r.total_bps) || null);
  return {
    periode: prd.periode_label,
    kalimat: `Padi ${prd.periode_label}: produksi ${fmt(Number(prd.total_bps))} ton dari luas panen ${fmt(lpNilai)} ha.`,
    seri,
    status: [
      { teks: `Data sampai ${prd.periode_label}`, nada: "ok" },
      { teks: dinas > 0 ? (dinasLp ? "Data Dinas lengkap" : "Dinas baru lapor produksi") : dinasLp ? "Dinas baru lapor luas panen" : "Dinas belum lapor", nada: dinas > 0 && dinasLp ? "ok" : "warn" },
    ],
    tiles: [
      { label: "Luas panen", value: lpNilai, unit: "ha" },
      { label: "Produksi padi (GKP)", value: Number(prd.total_bps), unit: "ton" },
      selisih == null
        ? { label: "Selisih BPS–Dinas", teks: "Belum ada", unit: "data Dinas bulan ini" }
        : { label: "Selisih BPS–Dinas", teks: `${selisih >= 0 ? "+" : ""}${fmt(selisih, 1)}%`, unit: "produksi" },
    ],
  };
}

// Jagung: luas panen utama dan produksi pipilan kering kadar air 14%, tanpa hijauan/muda.
export function ringkasJagung(rows, periodes) {
  const perBulan = periodes.filter((p) => p.jenis_periode === "bulanan");
  const periodById = Object.fromEntries(perBulan.map((p) => [p.id, p]));
  const produksi = rows.filter((r) => r.kode === "PR_JAG_PK14" && r.jenis_periode === "bulanan"
    && (Number(r.total_bps) > 0 || Number(r.total_dinas) > 0));
  const urutPeriode = (a, b) => {
    const pa = periodById[a.periode_id], pb = periodById[b.periode_id];
    return Number(pb?.tahun || b.tahun) - Number(pa?.tahun || a.tahun)
      || Number(pb?.nomor_periode || b.nomor_periode) - Number(pa?.nomor_periode || a.nomor_periode);
  };
  const prd = produksi.sort(urutPeriode)[0];
  if (!prd) return null;

  const sumber = Number(prd.total_bps) > 0 ? "BPS" : "Dinas";
  const field = sumber === "BPS" ? "total_bps" : "total_dinas";
  const nilaiProduksi = Number(prd[field]) || 0;
  const lp = rows.find((r) => r.kode === "LP_JAG" && r.periode_id === prd.periode_id);
  const nilaiLuas = Number(lp?.[field]) || 0;
  const produksiDinas = Number(prd.total_dinas) || 0;
  const selisih = Number(prd.total_bps) > 0 && produksiDinas > 0
    ? ((Number(prd.total_bps) - produksiDinas) / produksiDinas) * 100
    : null;
  const periodTerpilih = periodById[prd.periode_id];
  const monthsForTrend = perBulan.filter((p) => Number(p.tahun) < Number(periodTerpilih?.tahun || prd.tahun)
    || (Number(p.tahun) === Number(periodTerpilih?.tahun || prd.tahun) && Number(p.nomor_periode) <= Number(periodTerpilih?.nomor_periode || prd.nomor_periode)))
    .sort((a, b) => Number(a.tahun) - Number(b.tahun) || Number(a.nomor_periode) - Number(b.nomor_periode))
    .slice(-12);
  const productionByPeriod = Object.fromEntries(produksi.map((r) => [r.periode_id, r]));
  const seri = monthsForTrend.map((p) => {
    const row = productionByPeriod[p.id];
    if (!row) return null;
    return Number(row.total_bps) > 0 ? Number(row.total_bps) : Number(row.total_dinas) || null;
  });
  const labelPeriode = periodTerpilih?.periode_label || prd.periode_label;
  const luasDinas = Number(lp?.total_dinas) || 0;

  return {
    periode: labelPeriode,
    sumber,
    kalimat: `Jagung ${labelPeriode}: luas panen ${fmt(nilaiLuas)} ha dan produksi pipilan kering 14% ${fmt(nilaiProduksi)} ton (${sumber}).`,
    seri,
    status: [
      { teks: `Data sampai ${labelPeriode}`, nada: "ok" },
      { teks: produksiDinas > 0 && luasDinas > 0 ? "Data Dinas lengkap" : produksiDinas > 0 ? "Dinas baru lapor produksi" : luasDinas > 0 ? "Dinas baru lapor luas panen" : "Dinas belum lapor", nada: produksiDinas > 0 && luasDinas > 0 ? "ok" : "warn" },
    ],
    tiles: [
      { label: "Luas panen jagung", value: nilaiLuas, unit: "ha" },
      { label: "Produksi jagung PK 14%", value: nilaiProduksi, unit: "ton" },
      selisih == null
        ? { label: "Selisih BPS–Dinas", teks: "Belum ada", unit: "produksi bulan ini" }
        : { label: "Selisih BPS–Dinas", teks: `${selisih >= 0 ? "+" : ""}${fmt(selisih, 1)}%`, unit: "produksi" },
    ],
  };
}

// Hortikultura: tahun terbaru, Januari sampai bulan terakhir yang datanya lengkap, dibanding periode sama tahun lalu.
export function ringkasHor(variables, periodes, rows) {
  const varById = {}, nama = {}, sat = {};
  for (const v of variables) {
    const [pre, ...r] = v.kode.split("_");
    const k = r.join("_");
    varById[v.id] = [k, pre];
    nama[k] = v.nama.replace(/^(Produksi|Luas panen) /, "");
    sat[`${k}|${pre}`] = v.satuan;
  }
  const per = {};
  for (const p of periodes) if (p.jenis_periode === "bulanan") per[p.id] = [Number(p.tahun), Number(p.nomor_periode)];
  const tot = {}, cnt = {};
  for (const [vid, pid, , val] of rows) {
    const vk = varById[vid], pk = per[pid];
    if (!vk || !pk) continue;
    const key = `${pk[0]}|${pk[1]}|${vk[0]}|${vk[1]}`;
    tot[key] = (tot[key] || 0) + val;
    if (vk[1] === "PRD") { cnt[pk[0]] = cnt[pk[0]] || {}; cnt[pk[0]][pk[1]] = (cnt[pk[0]][pk[1]] || 0) + 1; }
  }
  const tahun = Math.max(...Object.keys(cnt).map(Number));
  if (!Number.isFinite(tahun)) return null;
  const bulan = Object.keys(cnt[tahun]).map(Number);
  const med = median(bulan.map((m) => cnt[tahun][m]));
  const b = Math.max(...bulan.filter((m) => cnt[tahun][m] >= 0.5 * med)); // bulan terakhir yang datanya lengkap
  const ada = Math.max(...bulan);
  const koms = [...new Set(Object.values(varById).map(([k]) => k))].filter((k) => !GABUNGAN.has(k));
  const jumlah = (th, pre, k) => { let s = 0; for (let m = 1; m <= b; m++) s += tot[`${th}|${m}|${k}|${pre}`] || 0; return s; };
  const total = (th, pre) => koms.filter((k) => pre === "PRD" || sat[`${k}|LP`] === "Ha").reduce((a, k) => a + jumlah(th, pre, k), 0);
  const top = koms.map((k) => [k, jumlah(tahun, "PRD", k)]).sort((x, y) => y[1] - x[1])[0];
  const seri = [];
  for (let i = 11; i >= 0; i--) { // 12 bulan terakhir yang lengkap
    let th = tahun, m = b - i;
    while (m < 1) { m += 12; th -= 1; }
    seri.push(koms.reduce((a, k) => a + (tot[`${th}|${m}|${k}|PRD`] || 0), 0) || null);
  }
  const prd = total(tahun, "PRD"), delta = pct(prd, total(tahun - 1, "PRD"));
  const periode = `${b === 1 ? "Januari" : `Januari–${BULAN_PANJANG[b - 1]}`} ${tahun}`;
  return {
    periode,
    sumber: "sumber Dinas (Sipedas)",
    kalimat: `Hortikultura ${periode}: produksi ${fmt(prd)} kuintal${delta == null ? "" : `, ${delta >= 0 ? "naik" : "turun"} ${fmt(Math.abs(delta), 1)}% dibanding ${tahun - 1}`}.`,
    seri,
    status: [
      { teks: `Data sampai ${BULAN_PANJANG[b - 1]} ${tahun}`, nada: "ok" },
      ...(ada > b ? [{ teks: `${BULAN_PANJANG[ada - 1]} masih sementara`, nada: "warn" }] : []),
    ],
    tiles: [
      { label: "Produksi", value: prd, unit: "kuintal", delta, vs: tahun - 1 },
      { label: "Luas panen", value: total(tahun, "LP"), unit: "ha", delta: pct(total(tahun, "LP"), total(tahun - 1, "LP")), vs: tahun - 1 },
      { label: "Komoditas terbesar", teks: nama[top[0]] || top[0], unit: `${ringkas(top[1])} kuintal` },
    ],
  };
}
