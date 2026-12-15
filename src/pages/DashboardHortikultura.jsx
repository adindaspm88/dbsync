import { useEffect, useMemo, useState } from "react";
import { Info, Sprout, TrendingDown, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getHortikulturaData, getLookups, getModuleVariables } from "../services/dashboardService";
import PETA from "../data/jabarKabkot.json";

// Sumber data: Sipedas SPH-SBS (Kementan), kolom "habis+belum", ditarik 26 November 2026.
const NAMA = {
  BWD: "Bawang Daun", BMR: "Bawang Merah", BPT: "Bawang Putih", BYMSY: "Bayam", BCS: "Buncis", CBB: "Cabai Besar (gabungan)",
  CBBTW: "Cabai Besar TW/Teropong", CBBKR: "Cabai Keriting", CRW: "Cabai Rawit", JMR: "Jamur (gabungan)", JMRLL: "Jamur Lainnya",
  JMRMR: "Jamur Merang", JMRTR: "Jamur Tiram", KCGPJ: "Kacang Panjang", KKG: "Kangkung", KBK: "Kembang Kol", KTG: "Kentang",
  KBS: "Kubis", LBUSI: "Labu Siam", MLN: "Melon", TMN: "Mentimun", PPR: "Paprika", SWI: "Petsai/Sawi", SMK: "Semangka",
  SBR: "Stroberi", TRG: "Terung", TMT: "Tomat", WTL: "Wortel",
};
const KELOMPOK = [
  ["Sayuran daun", ["BYMSY", "KKG", "SWI", "BWD"]],
  ["Sayuran buah", ["CRW", "CBB", "CBBKR", "CBBTW", "TMT", "TRG", "TMN", "BCS", "KCGPJ", "LBUSI", "PPR"]],
  ["Umbi dan kol", ["BMR", "BPT", "KTG", "WTL", "KBS", "KBK"]],
  ["Buah semusim", ["MLN", "SMK", "SBR"]],
  ["Jamur", ["JMR", "JMRTR", "JMRMR", "JMRLL"]],
];
const GABUNGAN = new Set(["CBB", "JMR"]); // sama dengan jumlah jenis di bawahnya; tidak ikut peringkat agar tidak dihitung dua kali
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const BULAN_PANJANG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const KOLOM = { PRD: "Produksi", LP: "Luas panen" };

const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? "–" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: d }).format(v));
const ringkas = (v) => (Math.abs(v) >= 1e6 ? `${fmt(v / 1e6, 1)} jt` : Math.abs(v) >= 1e3 ? `${fmt(v / 1e3, 0)} rb` : fmt(v));
const ensure = (o, k) => o[k] || (o[k] = {});
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const wilayahLabel = (w) => (Number(w.kode_wilayah) < 3271 ? "Kab. " : "") + w.nama_wilayah.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

// Jumlah nilai komoditas k, kolom pre, tahun th, Januari s.d. bulan b (untuk satu wilayah bila wid diberikan).
function jumlah(idx, k, pre, th, b, wid) {
  const t = idx[k]?.[pre]?.[th];
  if (!t) return 0;
  let s = 0;
  for (let m = 1; m <= b; m++) {
    const mm = t[m];
    if (!mm) continue;
    if (wid != null) s += mm[wid] || 0;
    else for (const x in mm) s += mm[x];
  }
  return s;
}
const bulanan = (idx, k, pre, th, m) => { const mm = idx[k]?.[pre]?.[th]?.[m]; if (!mm) return null; let s = 0; for (const x in mm) s += mm[x]; return s; };
const persen = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

function Perubahan({ pct, pembanding }) {
  if (pct == null) return <span className="text-sm text-slate-400">Belum ada pembanding</span>;
  const naik = pct >= 0;
  const Ikon = naik ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-semibold ${naik ? "text-emerald-600" : "text-rose-600"}`}>
      <Ikon size={16} aria-hidden /> {naik ? "Naik" : "Turun"} {fmt(Math.abs(pct), 1)}%
      <span className="font-normal text-slate-500 dark:text-slate-400">dibanding {pembanding}</span>
    </span>
  );
}

function Kartu({ judul, nilai, satuan, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <p className="text-sm text-slate-500 dark:text-slate-400">{judul}</p>
      <p className="mt-1 text-2xl font-bold text-slate-800 dark:text-slate-100">{nilai} <span className="text-base font-medium text-slate-500">{satuan}</span></p>
      <div className="mt-2 min-h-[1.25rem]">{children}</div>
    </div>
  );
}

const Panel = ({ judul, sub, children, className = "" }) => (
  <section className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 ${className}`}>
    <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">{judul}</h3>
    {sub && <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{sub}</p>}
    {children}
  </section>
);

const selectCls = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";

// Peta kabupaten/kota (SVG, batas wilayah dari fasih_db.map_jabar_usaha): warna menurut kelas jumlah, lima kelas berdasarkan sebaran data.
const WARNA_PETA = ["#d1fae5", "#6ee7b7", "#34d399", "#059669", "#065f46"];
// Warna peta mode "Perubahan dibanding tahun lalu": merah turun, kuning relatif sama, hijau naik.
const KELAS_UBAH = [
  { warna: "#be123c", teks: "turun lebih dari 20%" },
  { warna: "#fda4af", teks: "turun 5–20%" },
  { warna: "#fef08a", teks: "relatif sama (−5% s.d. +5%)" },
  { warna: "#86efac", teks: "naik 5–20%" },
  { warna: "#15803d", teks: "naik lebih dari 20%" },
];
const warnaUbah = (p) => (p == null ? "#e2e8f0" : KELAS_UBAH[p < -20 ? 0 : p < -5 ? 1 : p <= 5 ? 2 : p <= 20 ? 3 : 4].warna);
function PetaSebaran({ tabel, sat, adaLalu, dipilih, setDipilih }) {
  const [hover, setHover] = useState(null);
  const [mode, setMode] = useState("jumlah");
  const ubah = adaLalu && mode === "ubah";
  const per = useMemo(() => Object.fromEntries(tabel.map((x) => [x.kode, x])), [tabel]);
  const batas = useMemo(() => {
    const v = tabel.map((x) => x.cur).filter((x) => x > 0).sort((a, b) => a - b);
    return v.length ? [1, 2, 3, 4].map((i) => v[Math.min(v.length - 1, Math.floor((v.length * i) / 5))]) : [];
  }, [tabel]);
  const kelas = (v) => (v > 0 ? batas.filter((b) => v >= b).length : -1);
  const warna = (v) => (v > 0 ? WARNA_PETA[kelas(v)] : "#e2e8f0");
  const label = (i) => (i === 0 ? `kurang dari ${ringkas(batas[0] ?? 0)}` : i === 4 ? `${ringkas(batas[3] ?? 0)} atau lebih` : `${ringkas(batas[i - 1] ?? 0)} – ${ringkas(batas[i] ?? 0)}`);
  const total = tabel.reduce((a, x) => a + x.cur, 0);
  const terpilih = tabel.find((x) => x.id === dipilih);
  const aktif = per[hover] || terpilih;
  const lima = [...tabel].sort((a, b) => b.cur - a.cur).slice(0, 5);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <svg viewBox={`0 0 ${PETA.w} ${PETA.h}`} className="mx-auto w-full max-w-[640px] text-white dark:text-slate-900" role="group" aria-label="Peta Jawa Barat per kabupaten/kota">
        {PETA.features.map((f) => {
          const x = per[f.kode], pilih = x && x.id === dipilih;
          return (
            <path key={f.kode} d={f.d} fillRule="evenodd" fill={ubah ? warnaUbah(x?.pct) : warna(x?.cur)} stroke={pilih ? "#047857" : "currentColor"} strokeWidth={pilih ? 4 : 1.5} strokeLinejoin="round"
              className="cursor-pointer outline-none transition-opacity hover:opacity-75 focus-visible:opacity-75" tabIndex={0} role="button"
              aria-label={`${x?.nama ?? f.nama}: ${fmt(x?.cur ?? 0, 1)} ${sat}`}
              onMouseEnter={() => setHover(f.kode)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(f.kode)} onBlur={() => setHover(null)}
              onClick={() => x && setDipilih(pilih ? null : x.id)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && x) { e.preventDefault(); setDipilih(pilih ? null : x.id); } }} />
          );
        })}
      </svg>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="group" aria-label="Tampilan peta">
          {[["jumlah", "Jumlah"], ["ubah", "Perubahan vs tahun lalu"]].map(([k, n]) => (
            <button key={k} type="button" disabled={k === "ubah" && !adaLalu} aria-pressed={(ubah ? "ubah" : "jumlah") === k} onClick={() => setMode(k)}
              className={`rounded-lg px-2 py-1.5 text-xs font-semibold disabled:opacity-40 ${(ubah ? "ubah" : "jumlah") === k ? "bg-emerald-600 text-white shadow" : "text-slate-600 dark:text-slate-300"}`}>{n}</button>
          ))}
        </div>
        <div className="min-h-[104px] rounded-2xl bg-slate-50 p-4 dark:bg-slate-800" aria-live="polite">
          {aktif ? (
            <>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{aktif.nama}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">{fmt(aktif.cur, 1)} <span className="text-base font-medium text-slate-500">{sat}</span></p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {fmt(aktif.share, 1)}% dari total Jawa Barat
                {adaLalu && aktif.pct != null && <> · <b className={aktif.pct >= 0 ? "text-emerald-600" : "text-rose-600"}>{aktif.pct >= 0 ? "▲" : "▼"} {fmt(Math.abs(aktif.pct), 1)}%</b> dibanding tahun lalu</>}
              </p>
            </>
          ) : <p className="text-sm text-slate-500 dark:text-slate-400">Arahkan kursor atau klik sebuah wilayah di peta untuk melihat angkanya.</p>}
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{ubah ? "Perubahan dibanding tahun lalu" : `Jumlah (${sat})`}</p>
          <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
            {(ubah ? KELAS_UBAH : WARNA_PETA.map((w, i) => ({ warna: w, teks: label(i) }))).map((k) => (ubah || batas.length > 0) && <li key={k.teks} className="flex items-center gap-2"><i className="h-3.5 w-6 rounded" style={{ background: k.warna }} />{k.teks}</li>)}
            <li className="flex items-center gap-2"><i className="h-3.5 w-6 rounded" style={{ background: "#e2e8f0" }} />{ubah ? "tidak ada pembanding" : "tidak ada data"}</li>
          </ul>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Lima terbesar</p>
          <ol className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
            {lima.map((x, i) => (
              <li key={x.id}><button type="button" onClick={() => setDipilih(x.id === dipilih ? null : x.id)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1 text-left hover:bg-emerald-50 dark:hover:bg-slate-800">
                <span>{i + 1}. {x.nama}</span><span className="tabular-nums text-slate-500">{fmt(x.share, 1)}%</span></button></li>
            ))}
          </ol>
          {total <= 0 && <p className="mt-2 text-xs text-slate-500">Belum ada nilai pada periode ini.</p>}
        </div>
      </div>
    </div>
  );
}

export default function DashboardHortikultura() {
  const [state, setState] = useState({ loading: true, error: "", variables: [], periodes: [], wilayahs: [], rows: [] });
  const [kom, setKom] = useState(null);
  const [kol, setKol] = useState("PRD");
  const [tahunPilih, setTahunPilih] = useState(null);
  const [bulanPilih, setBulanPilih] = useState(null);
  const [urut, setUrut] = useState({ k: "cur", d: -1 });
  const [dipilih, setDipilih] = useState(null); // id wilayah yang diklik di peta atau tabel

  useEffect(() => {
    let on = true;
    Promise.all([getModuleVariables("HOR"), getLookups(), getHortikulturaData()])
      .then(([variables, lk, rows]) => on && setState({ loading: false, error: "", variables, periodes: lk.periodes, wilayahs: lk.wilayahs, rows }))
      .catch(() => on && setState((s) => ({ ...s, loading: false, error: "Data hortikultura tidak dapat dimuat. Pastikan backend berjalan." })));
    return () => { on = false; };
  }, []);

  const model = useMemo(() => {
    const varById = {}, satuan = {}, komSet = new Set();
    for (const v of state.variables) {
      const [pre, ...r] = v.kode.split("_");
      const k = r.join("_");
      varById[v.id] = [k, pre];
      satuan[`${k}|${pre}`] = v.satuan;
      komSet.add(k);
    }
    const per = {};
    for (const p of state.periodes) if (p.jenis_periode === "bulanan") per[p.id] = [Number(p.tahun), Number(p.nomor_periode)];
    const idx = {}, cnt = {};
    for (const [vid, pid, wid, val] of state.rows) {
      const vk = varById[vid], pk = per[pid];
      if (!vk || !pk) continue;
      ensure(ensure(ensure(ensure(idx, vk[0]), vk[1]), pk[0]), pk[1])[wid] = val;
      if (vk[1] === "PRD") { cnt[pk[0]] = cnt[pk[0]] || {}; cnt[pk[0]][pk[1]] = (cnt[pk[0]][pk[1]] || 0) + 1; }
    }
    // Bulan dianggap lengkap bila jumlah data yang masuk minimal separuh dari bulan biasanya.
    const info = {};
    for (const th of Object.keys(cnt)) {
      const bln = Object.keys(cnt[th]).map(Number).sort((a, b) => a - b);
      const med = median(bln.map((m) => cnt[th][m]));
      info[th] = { ada: Math.max(...bln), lengkap: Math.max(...bln.filter((m) => cnt[th][m] >= 0.5 * med)) };
    }
    return { satuan, komList: [...komSet], idx, info, tahunList: Object.keys(cnt).map(Number).sort((a, b) => b - a) };
  }, [state]);

  const kabkot = useMemo(() => state.wilayahs.filter((w) => w.level_wilayah === "kabkot").sort((a, b) => a.kode_wilayah.localeCompare(b.kode_wilayah)), [state.wilayahs]);

  const tahun = tahunPilih ?? model.tahunList[0];
  const info = model.info[tahun];
  const bulan = Math.min(bulanPilih ?? info?.lengkap ?? 12, info?.ada ?? 12);
  const { idx } = model;
  const periodeTeks = bulan === 1 ? `Januari ${tahun}` : `Januari–${BULAN_PANJANG[bulan - 1]} ${tahun}`;
  const pembanding = `periode sama ${tahun - 1}`;
  const adaLalu = model.tahunList.includes(tahun - 1);

  const peringkatKom = useMemo(() => {
    if (!tahun) return [];
    return model.komList
      .filter((k) => !GABUNGAN.has(k) && !(kol === "LP" && model.satuan[`${k}|LP`] !== "Ha"))
      .map((k) => ({ kode: k, nama: NAMA[k] || k, v: jumlah(idx, k, kol, tahun, bulan) }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v);
  }, [model, idx, kol, tahun, bulan]);

  const komAktif = kom && model.komList.includes(kom) ? kom : (kol === "PRD" ? peringkatKom[0]?.kode : null) || peringkatKom[0]?.kode || model.komList[0];

  const s = useMemo(() => {
    if (!komAktif || !tahun) return null;
    const hitung = (pre) => ({ cur: jumlah(idx, komAktif, pre, tahun, bulan), prev: jumlah(idx, komAktif, pre, tahun - 1, bulan), sat: model.satuan[`${komAktif}|${pre}`] });
    const prd = hitung("PRD"), lp = hitung("LP");
    const prodv = lp.sat === "Ha" && lp.cur > 0 ? { cur: prd.cur / lp.cur, prev: lp.prev > 0 ? prd.prev / lp.prev : 0 } : null;
    const seri = BULAN.map((n, i) => {
      const m = i + 1;
      return { bulan: n, cur: m <= bulan ? bulanan(idx, komAktif, kol, tahun, m) : null, prev: bulanan(idx, komAktif, kol, tahun - 1, m) };
    });
    const puncak = seri.reduce((a, x, i) => (x.cur != null && x.cur > (a?.v ?? -1) ? { m: i, v: x.cur } : a), null);
    const tabel = kabkot.map((w) => {
      const cur = jumlah(idx, komAktif, kol, tahun, bulan, w.id), prev = jumlah(idx, komAktif, kol, tahun - 1, bulan, w.id);
      return { id: w.id, kode: w.kode_wilayah, nama: wilayahLabel(w), cur, prev, pct: persen(cur, prev) };
    });
    const total = tabel.reduce((a, x) => a + x.cur, 0);
    tabel.forEach((x) => { x.share = total > 0 ? (x.cur / total) * 100 : 0; });
    return { prd, lp, prodv, seri, puncak, tabel, total, sat: model.satuan[`${komAktif}|${kol}`] };
  }, [idx, model, komAktif, tahun, bulan, kol, kabkot]);

  if (state.loading) return <div className="p-10 text-center text-slate-500">Memuat dashboard hortikultura…</div>;
  if (state.error) return <div role="alert" className="rounded-2xl bg-amber-50 p-4 text-amber-800">{state.error}</div>;
  if (!s) return <div className="p-10 text-center text-slate-500">Belum ada data hortikultura.</div>;

  const urutan = [...s.tabel].sort((a, b) => {
    const va = urut.k === "nama" ? a.nama : a[urut.k] ?? -Infinity, vb = urut.k === "nama" ? b.nama : b[urut.k] ?? -Infinity;
    return (va < vb ? -1 : va > vb ? 1 : 0) * urut.d;
  });
  const maks = Math.max(...s.tabel.map((x) => x.cur), 1);
  const lima = [...s.tabel].sort((a, b) => b.cur - a.cur).slice(0, 5);
  const bagianLima = lima.reduce((a, x) => a + x.share, 0);
  const pctKol = persen(s.sat && (kol === "PRD" ? s.prd.cur : s.lp.cur), kol === "PRD" ? s.prd.prev : s.lp.prev);
  const namaKom = NAMA[komAktif] || komAktif;
  const bulanSementara = info && info.ada > info.lengkap ? info.ada : null;
  const sortHead = (k, label, kanan) => (
    <th className={`cursor-pointer select-none px-3 py-2 ${kanan ? "text-right" : "text-left"}`} onClick={() => setUrut((u) => ({ k, d: u.k === k ? -u.d : -1 }))}>
      {label}{urut.k === k ? (urut.d < 0 ? " ▼" : " ▲") : ""}
    </th>
  );

  return (
    <div className="space-y-5">
      <header className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700"><Sprout size={24} /></div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Hortikultura: Sayuran dan Buah Semusim</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Bahan monitoring dan evaluasi (monev) produksi dan luas panen per kabupaten/kota Jawa Barat. Sumber: laporan Dinas melalui Sipedas, ditarik 26 November 2026.</p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Komoditas
          <select className={`${selectCls} mt-1`} value={komAktif} onChange={(e) => setKom(e.target.value)}>
            {KELOMPOK.map(([nm, ks]) => {
              const ada = ks.filter((k) => model.komList.includes(k));
              return ada.length ? <optgroup key={nm} label={nm}>{ada.map((k) => <option key={k} value={k}>{NAMA[k] || k}</option>)}</optgroup> : null;
            })}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Tahun
          <select className={`${selectCls} mt-1`} value={tahun} onChange={(e) => { setTahunPilih(Number(e.target.value)); setBulanPilih(null); }}>
            {model.tahunList.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Dihitung sampai bulan
          <select className={`${selectCls} mt-1`} value={bulan} onChange={(e) => setBulanPilih(Number(e.target.value))}>
            {BULAN_PANJANG.slice(0, info?.ada ?? 12).map((n, i) => <option key={n} value={i + 1}>{n}{i + 1 > (info?.lengkap ?? 12) ? " (sementara)" : ""}</option>)}
          </select>
        </label>
        <div>
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Tampilkan grafik dan tabel untuk</span>
          <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="group">
            {Object.entries(KOLOM).map(([k, n]) => (
              <button key={k} type="button" aria-pressed={kol === k} onClick={() => setKol(k)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${kol === k ? "bg-emerald-600 text-white shadow" : "text-slate-600 dark:text-slate-300"}`}>{n}</button>
            ))}
          </div>
        </div>
      </div>

      {bulanSementara && (
        <div className="flex items-start gap-2 rounded-2xl bg-sky-50 p-3 text-sm text-sky-800 dark:bg-sky-950 dark:text-sky-200">
          <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
          <span>Data {BULAN_PANJANG[bulanSementara - 1]} {tahun} baru masuk sebagian, jadi secara bawaan tidak ikut dihitung agar perbandingan adil. Bulan itu bisa dipilih di kolom “Dihitung sampai bulan”.</span>
        </div>
      )}

      <div className="rounded-3xl bg-emerald-50 p-5 text-slate-700 dark:bg-emerald-950 dark:text-emerald-100">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Ringkasan</p>
        <p className="mt-1 text-base leading-relaxed">
          {KOLOM[kol]} <b>{namaKom}</b> {periodeTeks} sebesar <b>{fmt(kol === "PRD" ? s.prd.cur : s.lp.cur)} {s.sat}</b>
          {pctKol != null && <>, <b>{pctKol >= 0 ? "naik" : "turun"} {fmt(Math.abs(pctKol), 1)}%</b> dibanding {pembanding}</>}.
          {s.total > 0 && <> Daerah terbesar: {lima.slice(0, 3).map((x) => `${x.nama} (${fmt(x.share, 1)}%)`).join(", ")}. Lima daerah teratas menyumbang {fmt(bagianLima, 0)}% dari total Jawa Barat.</>}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kartu judul={`Produksi ${periodeTeks}`} nilai={fmt(s.prd.cur)} satuan={s.prd.sat}>
          <Perubahan pct={adaLalu ? persen(s.prd.cur, s.prd.prev) : null} pembanding={pembanding} />
        </Kartu>
        <Kartu judul={`Luas panen ${periodeTeks}`} nilai={fmt(s.lp.cur, 1)} satuan={s.lp.sat}>
          <Perubahan pct={adaLalu ? persen(s.lp.cur, s.lp.prev) : null} pembanding={pembanding} />
        </Kartu>
        <Kartu judul="Produktivitas (produksi per luas panen)" nilai={s.prodv ? fmt(s.prodv.cur, 1) : "–"} satuan={s.prodv ? "kuintal/ha" : ""}>
          {s.prodv ? <Perubahan pct={adaLalu ? persen(s.prodv.cur, s.prodv.prev) : null} pembanding={pembanding} /> : <span className="text-sm text-slate-400">Tidak tersedia (luas panen bukan dalam hektar)</span>}
        </Kartu>
        <Kartu judul={`Bulan tertinggi (${KOLOM[kol].toLowerCase()})`} nilai={s.puncak ? BULAN_PANJANG[s.puncak.m] : "–"} satuan={tahun}>
          {s.puncak && <span className="text-sm text-slate-500 dark:text-slate-400">{fmt(s.puncak.v)} {s.sat}</span>}
        </Kartu>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel judul={`Tren bulanan ${KOLOM[kol].toLowerCase()} ${namaKom}`} sub={`Satuan: ${s.sat}. Garis tebal ${tahun}, garis putus-putus ${tahun - 1}.`}>
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <LineChart data={s.seri} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                <XAxis dataKey="bulan" tick={{ fill: "#64748b", fontSize: 12 }} />
                <YAxis tickFormatter={ringkas} tick={{ fill: "#64748b", fontSize: 12 }} width={56} />
                <Tooltip formatter={(v) => `${fmt(v, 1)} ${s.sat}`} />
                <Legend />
                <Line name={String(tahun)} dataKey="cur" stroke="#059669" strokeWidth={3} dot={{ r: 3 }} connectNulls={false} />
                {adaLalu && <Line name={String(tahun - 1)} dataKey="prev" stroke="#94a3b8" strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel judul={`Peringkat komoditas menurut ${KOLOM[kol].toLowerCase()}`} sub={`${periodeTeks}, satuan ${kol === "PRD" ? "kuintal" : "hektar"}. Klik batang untuk melihat komoditasnya.`}>
          <div className="max-h-72 overflow-y-auto pr-1">
            <div style={{ height: Math.max(peringkatKom.length * 28, 120) }}>
              <ResponsiveContainer>
                <BarChart data={peringkatKom} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                  <XAxis type="number" tickFormatter={ringkas} tick={{ fill: "#64748b", fontSize: 12 }} />
                  <YAxis type="category" dataKey="nama" width={150} interval={0} tick={{ fill: "#475569", fontSize: 12 }} />
                  <Tooltip formatter={(v) => fmt(v, 1)} cursor={{ fill: "rgba(16,185,129,0.08)" }} />
                  <Bar dataKey="v" name={KOLOM[kol]} radius={[0, 6, 6, 0]} cursor="pointer" onClick={(d) => setKom((d.payload || d).kode)}>
                    {peringkatKom.map((x) => <Cell key={x.kode} fill={x.kode === komAktif ? "#047857" : "#6ee7b7"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          {kol === "LP" && <p className="mt-2 text-xs text-slate-500">Jamur tidak ditampilkan karena luas panennya dalam M2, bukan hektar.</p>}
        </Panel>
      </div>

      <Panel judul={`Peta sebaran ${KOLOM[kol].toLowerCase()} ${namaKom}`} sub={`${periodeTeks}, satuan ${s.sat}. Pilih tampilan jumlah atau perubahan dibanding tahun lalu.`}>
        <PetaSebaran tabel={s.tabel} sat={s.sat} adaLalu={adaLalu} dipilih={dipilih} setDipilih={setDipilih} />
      </Panel>

      <Panel judul={`${KOLOM[kol]} ${namaKom} per kabupaten/kota`} sub={`${periodeTeks}, satuan ${s.sat}. Klik judul kolom untuk mengurutkan.`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm text-slate-700 dark:text-slate-200">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
              <tr>{sortHead("nama", "Kabupaten/Kota")}{sortHead("cur", String(tahun), true)}{sortHead("prev", String(tahun - 1), true)}{sortHead("pct", "Perubahan", true)}{sortHead("share", "Kontribusi", true)}</tr>
            </thead>
            <tbody>
              {urutan.map((x) => (
                <tr key={x.id} onClick={() => setDipilih(x.id === dipilih ? null : x.id)} className={`cursor-pointer border-b border-slate-100 dark:border-slate-800 ${x.id === dipilih ? "bg-emerald-50 dark:bg-emerald-950" : ""}`}>
                  <td className="px-3 py-2 font-medium">{x.nama}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-2">
                      <div className="hidden h-2 w-24 overflow-hidden rounded-full bg-slate-100 sm:block dark:bg-slate-800"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(x.cur / maks) * 100}%` }} /></div>
                      <span className="w-24 text-right tabular-nums">{fmt(x.cur, 1)}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-500">{adaLalu ? fmt(x.prev, 1) : "–"}</td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${x.pct == null ? "text-slate-400" : x.pct >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {x.pct == null || !adaLalu ? "–" : `${x.pct >= 0 ? "▲" : "▼"} ${fmt(Math.abs(x.pct), 1)}%`}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(x.share, 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel judul="Catatan data">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
          <li>Sumber: Sipedas Kementerian Pertanian (menu SPH-SBS), berasal dari laporan Dinas. BPS tidak menghitung data hortikultura, jadi dashboard ini untuk monev, bukan perbandingan BPS–Dinas. Angka produksi dan luas panen adalah jumlah panen habis dan belum habis.</li>
          <li>Kolom kosong atau nol berarti belum ada laporan panen pada bulan itu, bukan berarti data hilang.</li>
          <li>“Cabai Besar (gabungan)” sama dengan Cabai Besar TW/Teropong ditambah Cabai Keriting, dan “Jamur (gabungan)” sama dengan jumlah tiga jenis jamur. Keduanya tidak masuk peringkat agar tidak terhitung dua kali.</li>
          <li>Luas panen jamur dalam M2 (bukan hektar), sehingga tidak ikut peringkat luas panen dan produktivitas.</li>
          <li>Kacang Merah, Labu Kuning, dan Lobak tidak ditampilkan karena belum ada data pada 2025–2026.</li>
          <li>Batas wilayah pada peta bersumber dari data peta wilayah Jawa Barat yang sudah ada di fasih_db (disederhanakan), sehingga cocok untuk gambaran sebaran, bukan untuk mengukur batas.</li>
        </ul>
      </Panel>
    </div>
  );
}
