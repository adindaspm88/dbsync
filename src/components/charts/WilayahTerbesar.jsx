import { useEffect, useMemo, useState } from "react";
import api from "../../services/api";
import PETA from "../../data/jabarKabkot.json";

const fmt = (v, d = 0) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: d }).format(v);
const label = (w) => (Number(w.kode_wilayah) < 3271 ? "Kab. " : "") + w.nama_wilayah.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const selectCls = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const WARNA = ["#d1fae5", "#6ee7b7", "#34d399", "#059669", "#065f46"];
const SUMBER = { bps: "BPS", dinas: "Dinas" };
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const ensure = (o, k) => o[k] || (o[k] = {});

// Daerah dengan luas tanam, luas panen, dan produksi terbesar: kartu per variabel, peta sebaran, dan peringkat. Jumlah = Januari sampai bulan terpilih.
export default function WilayahTerbesar({ kodeModul, variables, wilayahs, periodes, tahun }) {
  const [hasil, setHasil] = useState({ kunci: "", rows: [], galat: false });
  const [versi, setVersi] = useState("kab"); // versi data bila satu data punya dua baris (instansi kab/kota atau provinsi)
  const [kodeVar, setKodeVar] = useState(null);
  const [sumber, setSumber] = useState("bps");
  const [bulanPilih, setBulanPilih] = useState(null); // null = bulan terakhir yang ada datanya, per variabel
  const [hover, setHover] = useState(null);
  const [dipilih, setDipilih] = useState(null);

  useEffect(() => {
    if (!tahun) return undefined;
    let aktif = true;
    const kunci = `${tahun}|${versi}`;
    api.get(`/modules/${kodeModul}/wilayah`, { params: { tahun, versi } })
      .then((r) => aktif && setHasil({ kunci, rows: r.data, galat: false }))
      .catch(() => aktif && setHasil({ kunci, rows: [], galat: true }));
    return () => { aktif = false; };
  }, [kodeModul, tahun, versi]);

  const vars = useMemo(() => variables.filter((v) => !["LT_LLBS", "L_LBS"].includes(v.kode)), [variables]);
  const nomorById = useMemo(() => Object.fromEntries(periodes.filter((p) => p.jenis_periode === "bulanan").map((p) => [p.id, Number(p.nomor_periode)])), [periodes]);
  const kab = useMemo(() => Object.fromEntries(wilayahs.filter((w) => w.level_wilayah === "kabkot").map((w) => [w.id, { id: w.id, kode: w.kode_wilayah, nama: label(w) }])), [wilayahs]);
  const idx = useMemo(() => {
    const m = {};
    for (const [vid, pid, wid, b, d, g] of hasil.rows) {
      const n = nomorById[pid];
      if (n) ensure(ensure(m, vid), n)[wid] = [b, d, g];
    }
    return m;
  }, [hasil.rows, nomorById]);

  const s = sumber === "bps" ? 0 : 1;
  const hitung = (vid, sampai) => { // jumlah Januari..sampai per wilayah
    const out = {}; const per = idx[vid] || {};
    for (let n = 1; n <= sampai; n++) for (const [wid, v] of Object.entries(per[n] || {})) out[wid] = (out[wid] || 0) + v[s];
    return out;
  };
  const terakhir = (vid) => Math.max(0, ...Object.entries(idx[vid] || {}).filter(([, m]) => Object.values(m).some((v) => v[s] > 0)).map(([n]) => Number(n)));
  const ganda = (vid, sampai) => Object.entries(idx[vid] || {}).some(([n, m]) => Number(n) <= sampai && Object.values(m).some((v) => v[2] & (s + 1)));
  const ringkas = (vid) => {
    const sampai = bulanPilih ?? terakhir(vid);
    const daftar = Object.entries(hitung(vid, sampai)).map(([wid, nilai]) => ({ ...kab[wid], nilai })).filter((x) => x.nama && x.nilai > 0).sort((a, b) => b.nilai - a.nilai);
    const total = daftar.reduce((a, x) => a + x.nilai, 0);
    return { sampai, daftar: daftar.map((x) => ({ ...x, share: total > 0 ? (x.nilai / total) * 100 : 0 })), total, ganda: ganda(vid, sampai) };
  };
  const periodeTeks = (sampai) => (sampai <= 1 ? `Januari ${tahun}` : `Januari–${BULAN[sampai - 1]} ${tahun}`);

  const variabel = vars.find((v) => v.kode === kodeVar) || vars[0];
  const semua = Object.fromEntries(vars.map((v) => [v.id, ringkas(v.id)]));
  const pilih = variabel ? semua[variabel.id] : null;
  const bulanMaks = Math.max(0, ...vars.map((v) => terakhir(v.id)));
  const nilaiKab = Object.fromEntries((pilih?.daftar || []).map((x) => [x.kode, x]));
  const urut = (pilih?.daftar || []).map((x) => x.nilai).sort((a, b) => a - b);
  const batas = urut.length ? [1, 2, 3, 4].map((i) => urut[Math.min(urut.length - 1, Math.floor((urut.length * i) / 5))]) : [];
  const warna = (v) => (v > 0 ? WARNA[batas.filter((b) => v >= b).length] : "#e2e8f0");
  const aktif = nilaiKab[hover] || (pilih?.daftar || []).find((x) => x.kode === dipilih);
  const ranking = (pilih?.daftar || []).findIndex((x) => x.kode === aktif?.kode) + 1;

  if (hasil.galat) return <p role="alert" className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">Data per kabupaten/kota tidak dapat dimuat.</p>;
  if (hasil.kunci !== `${tahun}|${versi}`) return <p className="mt-6 text-sm text-slate-500">Memuat data per kabupaten/kota…</p>;
  if (!variabel || !bulanMaks) {
    if (kodeModul === "JAG") return (
      <div className="mt-4 grid grid-cols-1 items-center gap-5 lg:grid-cols-2">
        <svg viewBox={`0 0 ${PETA.w} ${PETA.h}`} className="mx-auto w-full max-w-[560px] text-white dark:text-slate-900" role="img" aria-label={`Peta kabupaten/kota Jawa Barat; data ${SUMBER[sumber]} Jagung per kabupaten/kota belum tersedia`}>
          {PETA.features.map((f) => <path key={f.kode} d={f.d} fill="#e2e8f0" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" className="dark:fill-slate-700" />)}
        </svg>
        <p className="rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600 dark:bg-slate-800 dark:text-slate-300">Belum ada data {SUMBER[sumber]} Jagung per kabupaten/kota pada {tahun}. Peta akan terisi setelah data tingkat kabupaten/kota tersedia.</p>
      </div>
    );
    return <p className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">Belum ada data per kabupaten/kota dari {SUMBER[sumber]} pada {tahun}.</p>;
  }

  const lima = pilih.daftar.slice(0, 5), bagianLima = lima.reduce((a, x) => a + x.share, 0), satuan = variabel.satuan || "";
  return (
    <div className="mt-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">Daerah dengan luas tanam, luas panen, dan produksi terbesar. Jumlah dihitung dari Januari sampai bulan terpilih, per kabupaten/kota.</p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Sumber data</span>
          <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="group">
            {Object.entries(SUMBER).map(([k, n]) => (
              <button key={k} type="button" aria-pressed={sumber === k} onClick={() => { setSumber(k); setBulanPilih(null); setDipilih(null); }}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${sumber === k ? "bg-emerald-600 text-white shadow" : "text-slate-600 dark:text-slate-300"}`}>{n}</button>
            ))}
          </div>
        </div>
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Variabel
          <select className={`${selectCls} mt-1`} value={variabel.kode} onChange={(e) => { setKodeVar(e.target.value); setDipilih(null); }}>
            {vars.map((v) => <option key={v.kode} value={v.kode}>{v.nama}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Dihitung sampai bulan
          <select className={`${selectCls} mt-1`} value={bulanPilih ?? ""} onChange={(e) => setBulanPilih(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Bulan terakhir yang ada datanya</option>
            {BULAN.slice(0, bulanMaks).map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
        </label>
      </div>

      {vars.some((v) => semua[v.id].ganda) && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <span>Sebagian data Januari–Mei punya dua versi dengan nilai berbeda (instansi kab/kota dan instansi provinsi). Pilih versi yang dipakai untuk peringkat:</span>
          <div className="inline-grid grid-cols-2 gap-1 rounded-xl bg-white/70 p-1 dark:bg-slate-800" role="group" aria-label="Versi data ganda">
            {[["kab", "Kab/kota"], ["prov", "Provinsi"]].map(([k, n]) => (
              <button key={k} type="button" aria-pressed={versi === k} onClick={() => { setVersi(k); setDipilih(null); }}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${versi === k ? "bg-emerald-600 text-white" : "text-slate-700 dark:text-slate-200"}`}>{n}</button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {vars.map((v) => {
          const r = semua[v.id];
          return (
            <button key={v.kode} type="button" onClick={() => { setKodeVar(v.kode); setDipilih(null); }} aria-pressed={v.kode === variabel.kode}
              className={`rounded-2xl border p-4 text-left transition ${v.kode === variabel.kode ? "border-emerald-500 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950" : "border-slate-200 bg-white hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900"}`}>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{v.nama} <span className="font-medium text-slate-500">({v.satuan})</span></p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.daftar.length ? `${periodeTeks(r.sampai)} · ${SUMBER[sumber]}` : `Belum ada data ${SUMBER[sumber]}`}</p>
              <ol className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                {r.daftar.slice(0, 3).map((x, i) => (
                  <li key={x.kode}>
                    <div className="flex items-baseline justify-between gap-2"><span>{i + 1}. {x.nama}</span><span className="tabular-nums text-slate-500">{fmt(x.nilai)} ({fmt(x.share, 1)}%)</span></div>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(x.nilai / r.daftar[0].nilai) * 100}%` }} /></div>
                  </li>
                ))}
              </ol>
              {r.ganda && <p className="mt-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">Januari–Mei memuat dua versi data; dipakai versi {versi === "kab" ? "kab/kota" : "provinsi"}.</p>}
            </button>
          );
        })}
      </div>

      <div className="mt-6 rounded-3xl bg-emerald-50 p-5 text-slate-700 dark:bg-emerald-950 dark:text-emerald-100">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Ringkasan</p>
        <p className="mt-1 text-base leading-relaxed">
          {variabel.nama} ({SUMBER[sumber]}) {periodeTeks(pilih.sampai)}: terbesar di <b>{lima[0].nama}</b> ({fmt(lima[0].nilai)} {satuan}, {fmt(lima[0].share, 1)}%)
          {lima[1] ? <>, diikuti {lima[1].nama}{lima[2] ? ` dan ${lima[2].nama}` : ""}</> : null}. Lima daerah teratas menyumbang {fmt(bagianLima, 0)}% dari total {fmt(pilih.total)} {satuan}.
        </p>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <svg viewBox={`0 0 ${PETA.w} ${PETA.h}`} className="mx-auto w-full max-w-[560px] text-white dark:text-slate-900" role="group" aria-label={`Peta sebaran ${variabel.nama} per kabupaten/kota`}>
          {PETA.features.map((f) => {
            const x = nilaiKab[f.kode], pilihIni = x && x.kode === dipilih;
            return (
              <path key={f.kode} d={f.d} fillRule="evenodd" fill={warna(x?.nilai)} stroke={pilihIni ? "#047857" : "currentColor"} strokeWidth={pilihIni ? 4 : 1.5} strokeLinejoin="round"
                className="cursor-pointer outline-none transition-opacity hover:opacity-75 focus-visible:opacity-75" tabIndex={0} role="button" aria-label={`${x?.nama ?? f.nama}: ${fmt(x?.nilai ?? 0)} ${satuan}`}
                onMouseEnter={() => setHover(f.kode)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(f.kode)} onBlur={() => setHover(null)}
                onClick={() => x && setDipilih(pilihIni ? null : x.kode)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && x) { e.preventDefault(); setDipilih(pilihIni ? null : x.kode); } }} />
            );
          })}
        </svg>
        <div className="space-y-4">
          <div className="min-h-[96px] rounded-2xl bg-slate-50 p-4 dark:bg-slate-800" aria-live="polite">
            {aktif ? (
              <>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{aktif.nama} · peringkat {ranking} dari {pilih.daftar.length}</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">{fmt(aktif.nilai)} <span className="text-base font-medium text-slate-500">{satuan}</span></p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{fmt(aktif.share, 1)}% dari total Jawa Barat</p>
              </>
            ) : <p className="text-sm text-slate-500 dark:text-slate-400">Arahkan kursor atau klik sebuah wilayah di peta untuk melihat jumlahnya. Abu-abu berarti belum ada data.</p>}
          </div>
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            {batas.length > 0 && WARNA.map((w, i) => (
              <li key={w} className="flex items-center gap-2"><i className="h-3 w-5 rounded" style={{ background: w }} />{i === 0 ? `kurang dari ${fmt(batas[0])}` : i === 4 ? `${fmt(batas[3])} atau lebih` : `${fmt(batas[i - 1])} – ${fmt(batas[i])}`} {satuan}</li>
            ))}
          </ul>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-slate-700 dark:text-slate-200">
              <thead className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-700"><tr><th className="py-1.5">#</th><th className="py-1.5">Daerah</th><th className="py-1.5 text-right">{variabel.nama} ({satuan})</th><th className="py-1.5 text-right">Kontribusi</th></tr></thead>
              <tbody>
                {pilih.daftar.slice(0, 10).map((x, i) => (
                  <tr key={x.kode} onClick={() => setDipilih(x.kode === dipilih ? null : x.kode)} className={`cursor-pointer border-b border-slate-100 dark:border-slate-800 ${x.kode === dipilih ? "bg-emerald-50 dark:bg-emerald-950" : ""}`}>
                    <td className="py-1.5 text-slate-500">{i + 1}</td><td className="py-1.5 font-medium">{x.nama}</td>
                    <td className="py-1.5 text-right tabular-nums">{fmt(x.nilai)}</td><td className="py-1.5 text-right tabular-nums">{fmt(x.share, 1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Sepuluh daerah terbesar dari {pilih.daftar.length} yang punya data. Klik kartu di atas untuk mengganti variabel.</p>
        </div>
      </div>
    </div>
  );
}
