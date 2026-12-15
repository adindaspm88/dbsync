import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import PETA from "../../data/jabarKabkot.json";
import TitikLuarLbs from "./TitikLuarLbs";
import WilayahTerbesar from "./WilayahTerbesar";
import { AMBANG, WARNA_STATUS, fmtPct, statusSelisih } from "../../utils/selisih";

const fmt = (v, d = 0) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: d }).format(v);
const label = (w) => (Number(w.kode_wilayah) < 3271 ? "Kab. " : "") + w.nama_wilayah.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const selectCls = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
// Merah makin tua bila selisih makin besar, agar peta tidak seragam ketika hampir semua daerah di atas ambang.
const warnaPeta = (x) => (!x ? "#e2e8f0" : x.st.kode !== "besar" ? WARNA_STATUS[x.st.kode] : Math.abs(x.st.pct) > 50 ? "#991b1b" : Math.abs(x.st.pct) > 25 ? "#dc2626" : "#f87171");

// Peringkat dan peta selisih BPS–Dinas per kabupaten/kota untuk satu variabel dan satu bulan.
export default function SelisihDaerah({ kodeModul, variables, data, wilayahs, periodes, tahun }) {
  const [kodeVar, setKodeVar] = useState(null);
  const [periodeId, setPeriodeId] = useState(null);
  const [hover, setHover] = useState(null);
  const [dipilih, setDipilih] = useState(null);
  const [hasil, setHasil] = useState({ kunci: "", rows: [], galat: false });
  const [mode, setMode] = useState("selisih");

  useEffect(() => {
    if (kodeModul !== "PAD" && mode === "titik") setMode("selisih");
  }, [kodeModul, mode]);

  // Bulan yang punya data BPS dan Dinas sekaligus, terbaru dulu.
  const bulanLengkap = (kode) => data.filter((r) => r.kode === kode && r.jenis_periode === "bulanan"
    && (kodeModul === "JAG" ? Number(r.total_bps) > 0 || Number(r.total_dinas) > 0 : Number(r.total_bps) > 0 && Number(r.total_dinas) > 0))
    .sort((a, b) => b.periode_id - a.periode_id);
  const kodeAktif = kodeVar ?? variables.find((v) => bulanLengkap(v.kode).length)?.kode ?? variables[0]?.kode;
  const periodeList = bulanLengkap(kodeAktif);
  const periode = periodeList.find((r) => r.periode_id === periodeId) ?? periodeList[0];
  const variabel = variables.find((v) => v.kode === kodeAktif);
  const kunci = variabel && periode ? `${variabel.id}|${periode.periode_id}` : "";

  useEffect(() => {
    if (!kunci) return undefined;
    let aktif = true;
    const [variabel_id, periode_id] = kunci.split("|");
    api.get("/recon", { params: { variabel_id, periode_id } })
      .then((r) => aktif && setHasil({ kunci, rows: r.data, galat: false }))
      .catch(() => aktif && setHasil({ kunci, rows: [], galat: true }));
    return () => { aktif = false; };
  }, [kunci]);

  const perNama = useMemo(() => Object.fromEntries(wilayahs.filter((w) => w.level_wilayah === "kabkot").map((w) => [w.nama_wilayah.toUpperCase(), w])), [wilayahs]);
  const daerah = useMemo(() => {
    // shortcut: /recon bisa mengulang baris per wilayah (data Dinas lebih dari satu baris); BPS diambil terbesar, Dinas dijumlahkan seperti total dashboard. Perbaiki di SQL /recon bila perlu.
    const m = {};
    for (const r of hasil.rows) {
      const w = perNama[String(r.nama_wilayah).toUpperCase()];
      if (!w) continue;
      if (!m[w.kode_wilayah]) m[w.kode_wilayah] = { kode: w.kode_wilayah, nama: label(w), bps: 0, dinas: 0 };
      m[w.kode_wilayah].bps = Math.max(m[w.kode_wilayah].bps, Number(r.bps) || 0);
      m[w.kode_wilayah].dinas += Number(r.dinas) || 0;
    }
    return Object.values(m).map((x) => ({ ...x, st: statusSelisih(x.bps, x.dinas) }));
  }, [hasil.rows, perNama]);

  const perKode = Object.fromEntries(daerah.map((x) => [x.kode, x]));
  const terbesar = daerah.filter((x) => x.st.pct != null).sort((a, b) => Math.abs(b.st.pct) - Math.abs(a.st.pct)).slice(0, 10);
  const hitung = (k) => daerah.filter((x) => x.st.kode === k).length;
  const besar = (lo, hi) => daerah.filter((x) => x.st.kode === "besar" && Math.abs(x.st.pct) > lo && Math.abs(x.st.pct) <= hi).length;
  const legenda = [
    { w: WARNA_STATUS.sesuai, t: `Sesuai (sampai ${AMBANG.sesuai}%)`, n: hitung("sesuai") },
    { w: WARNA_STATUS.cek, t: `Perlu dicek (${AMBANG.sesuai}–${AMBANG.cek}%)`, n: hitung("cek") },
    { w: "#f87171", t: `Besar (${AMBANG.cek}–25%)`, n: besar(AMBANG.cek, 25) },
    { w: "#dc2626", t: "Besar (25–50%)", n: besar(25, 50) },
    { w: "#991b1b", t: "Besar (lebih dari 50%)", n: besar(50, Infinity) },
    { w: WARNA_STATUS.kosong, t: "Salah satu belum ada", n: hitung("kosong") },
  ];
  const aktif = perKode[hover] || perKode[dipilih];
  const memuat = kunci && hasil.kunci !== kunci;
  const satuan = variabel?.satuan || "";
  const namaModul = kodeModul === "JAG" ? "Jagung" : "Padi";
  const dataProvinsi = hasil.rows.some((row) => wilayahs.some((w) => w.level_wilayah === "provinsi" && w.nama_wilayah.toUpperCase() === String(row.nama_wilayah).toUpperCase()));
  const modes = kodeModul === "PAD"
    ? [["selisih", "Selisih BPS–Dinas"], ["terbesar", "Wilayah terbesar"], ["titik", "Titik Luas Tanam Luar LBS"]]
    : [["selisih", "Selisih BPS–Dinas"], ["terbesar", "Wilayah terbesar"]];
  const modeAktif = kodeModul === "PAD" || mode === "terbesar" ? mode : "selisih";

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
      <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Peta {namaModul} per kabupaten/kota</h3>
      <div className={`mt-3 grid ${modes.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:max-w-2xl`} role="group" aria-label="Tampilan peta">
        {modes.map(([k, n]) => (
          <button key={k} type="button" aria-pressed={modeAktif === k} onClick={() => setMode(k)}
            className={`rounded-lg px-2 py-1.5 text-xs font-semibold sm:text-sm ${modeAktif === k ? "bg-emerald-600 text-white shadow" : "text-slate-600 dark:text-slate-300"}`}>{n}</button>
        ))}
      </div>
      {modeAktif === "titik" && kodeModul === "PAD" ? <TitikLuarLbs kodeModul={kodeModul} wilayahs={wilayahs} /> : modeAktif === "terbesar" ? <WilayahTerbesar kodeModul={kodeModul} variables={variables} wilayahs={wilayahs} periodes={periodes} tahun={tahun} /> : (
      <>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Selisih = Dinas − BPS, dalam persen terhadap BPS. Sampai {AMBANG.sesuai}% dianggap sesuai, {AMBANG.sesuai}–{AMBANG.cek}% perlu dicek, lebih dari {AMBANG.cek}% selisih besar.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Variabel
          <select className={`${selectCls} mt-1`} value={kodeAktif || ""} onChange={(e) => { setKodeVar(e.target.value); setPeriodeId(null); setDipilih(null); }}>
            {variables.map((v) => <option key={v.kode} value={v.kode}>{v.nama}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">{kodeModul === "JAG" ? "Bulan (data tersedia)" : "Bulan (yang datanya lengkap)"}
          <select className={`${selectCls} mt-1`} value={periode?.periode_id ?? ""} disabled={!periodeList.length} onChange={(e) => { setPeriodeId(Number(e.target.value)); setDipilih(null); }}>
            {periodeList.map((r) => <option key={r.periode_id} value={r.periode_id}>{r.periode_label}</option>)}
          </select>
        </label>
      </div>

      {!periode ? (
        <p className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">{kodeModul === "JAG" ? "Belum ada data bulanan Jagung pada tahun terpilih." : "Belum ada bulan dengan data BPS dan Dinas sekaligus untuk variabel ini pada tahun terpilih."}</p>
      ) : memuat ? (
        <p className="mt-6 text-sm text-slate-500">Memuat selisih per daerah…</p>
      ) : hasil.galat ? (
        <p role="alert" className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">Data selisih per daerah tidak dapat dimuat.</p>
      ) : kodeModul === "JAG" && !daerah.length ? (
        <div className="mt-5 grid grid-cols-1 items-center gap-5 lg:grid-cols-2">
          <svg viewBox={`0 0 ${PETA.w} ${PETA.h}`} className="mx-auto w-full max-w-[560px] text-white dark:text-slate-900" role="img" aria-label="Peta kabupaten/kota Jawa Barat; data Jagung per kabupaten/kota belum tersedia">
            {PETA.features.map((f) => <path key={f.kode} d={f.d} fill="#e2e8f0" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" className="dark:fill-slate-700" />)}
          </svg>
          <p className="rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{dataProvinsi ? "Data Jagung pada periode ini tercatat di tingkat Provinsi Jawa Barat, belum per kabupaten/kota. Nilai provinsi tidak dibagi ke kabupaten/kota, jadi peta selisih menunggu data wilayah yang lebih rinci." : "Belum ada data Jagung per kabupaten/kota untuk periode ini."}</p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <svg viewBox={`0 0 ${PETA.w} ${PETA.h}`} className="mx-auto w-full max-w-[560px] text-white dark:text-slate-900" role="group" aria-label="Peta selisih BPS dan Dinas per kabupaten/kota">
            {PETA.features.map((f) => {
              const x = perKode[f.kode], pilih = x && x.kode === dipilih;
              return (
                <path key={f.kode} d={f.d} fillRule="evenodd" fill={warnaPeta(x)} stroke={pilih ? "#0f172a" : "currentColor"} strokeWidth={pilih ? 4 : 1.5} strokeLinejoin="round"
                  className="cursor-pointer outline-none transition-opacity hover:opacity-75 focus-visible:opacity-75" tabIndex={0} role="button"
                  aria-label={`${x?.nama ?? f.nama}: ${x ? x.st.pct != null ? fmtPct(x.st.pct) : x.st.teks : "tidak ada data"}`}
                  onMouseEnter={() => setHover(f.kode)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(f.kode)} onBlur={() => setHover(null)}
                  onClick={() => x && setDipilih(pilih ? null : x.kode)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && x) { e.preventDefault(); setDipilih(pilih ? null : x.kode); } }} />
              );
            })}
          </svg>

          <div className="space-y-4">
            <div className="min-h-[96px] rounded-2xl bg-slate-50 p-4 dark:bg-slate-800" aria-live="polite">
              {aktif ? (
                <>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{aktif.nama}</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">BPS {fmt(aktif.bps, 1)} {satuan} · Dinas {aktif.st.kurang === "dinas" || aktif.st.kurang === "keduanya" ? "belum lapor" : `${fmt(aktif.dinas, 1)} ${satuan}`}</p>
                  <p className="mt-1 text-sm font-semibold" style={{ color: WARNA_STATUS[aktif.st.kode] }}>{aktif.st.pct != null ? `${fmtPct(aktif.st.pct)} · ${aktif.st.teks}` : aktif.st.teks}</p>
                </>
              ) : <p className="text-sm text-slate-500 dark:text-slate-400">Arahkan kursor atau klik sebuah wilayah di peta untuk melihat selisihnya.</p>}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              {legenda.map((l) => <li key={l.t} className="flex items-center gap-1.5"><i className="h-3 w-3 rounded" style={{ background: l.w }} />{l.t} <b>({l.n})</b></li>)}
            </ul>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-slate-700 dark:text-slate-200">
                <thead className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-700"><tr><th className="py-1.5">Daerah</th><th className="hidden py-1.5 text-right sm:table-cell">BPS</th><th className="hidden py-1.5 text-right sm:table-cell">Dinas</th><th className="py-1.5 text-right">Selisih</th></tr></thead>
                <tbody>
                  {terbesar.map((x) => (
                    <tr key={x.kode} onClick={() => setDipilih(x.kode === dipilih ? null : x.kode)} className={`cursor-pointer border-b border-slate-100 dark:border-slate-800 ${x.kode === dipilih ? "bg-emerald-50 dark:bg-emerald-950" : ""}`}>
                      <td className="py-1.5 font-medium">{x.nama}</td>
                      <td className="hidden py-1.5 text-right tabular-nums sm:table-cell">{fmt(x.bps)}</td>
                      <td className="hidden py-1.5 text-right tabular-nums sm:table-cell">{fmt(x.dinas)}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums" style={{ color: WARNA_STATUS[x.st.kode] }}>{fmtPct(x.st.pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Sepuluh daerah dengan selisih terbesar. Daerah yang salah satu datanya belum ada tidak diperingkat.</p>
            <Link to={`/modul/${kodeModul}/perbandingan/${kodeAktif}`} className="inline-block text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Lihat perbandingan lengkap →</Link>
          </div>
        </div>
      )}
      </>
      )}
    </section>
  );
}
