import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapPinned } from "lucide-react";
import PETA from "../../data/jabarKabkot.json";
import { getLuarLbsData } from "../../services/luarLbsService";
import { loadLeaflet } from "../../utils/leaflet";
import MapLocationModal from "../modal/MapLocationModal";
import TablePagination from "../tables/TablePagination";

const fmt = (v, d = 0) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: d }).format(v);
const label = (w) => (Number(w.kode_wilayah) < 3271 ? "Kab. " : "") + w.nama_wilayah.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const selectCls = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const WARNA = { sesuai: "#22c55e", beda: "#f59e0b" };
const UKURAN_HALAMAN = 10;
const GARIS_KAB = { color: "#ffffff", weight: 1.6, opacity: 0.95, fill: true, fillOpacity: 0 };
const GARIS_PILIH = { color: "#fde047", weight: 3.5, opacity: 1, fill: true, fillOpacity: 0 };

// Cincin tiap poligon (peta SVG) dipakai untuk menentukan kabupaten/kota tempat sebuah titik berada.
const CINCIN = PETA.features.map((f) => ({ kode: f.kode, rings: f.d.split("M").filter(Boolean).map((r) => r.replace("Z", "").split("L").map((p) => p.split(",").map(Number))) }));
function dalam(x, y, rings) { // genap-ganjil, jadi lubang poligon ikut terhitung
  let c = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const kabDari = (x, y) => CINCIN.find((c) => dalam(x, y, c.rings))?.kode;

// Titik lokasi Luas Tanam Luar LBS yang diinput Dinas: peta satelit Leaflet (bisa digeser dan di-zoom) dengan garis batas kab/kota, dan daftar yang bisa dibuka di peta "Lihat Lokasi".
export default function TitikLuarLbs({ kodeModul, wilayahs }) {
  const [rows, setRows] = useState(null); // null = sedang memuat
  const [galat, setGalat] = useState(false);
  const [periode, setPeriode] = useState("semua");
  const [hover, setHover] = useState(null);
  const [dipilih, setDipilih] = useState(null);
  const [kabPilih, setKabPilih] = useState(null);
  const [cari, setCari] = useState("");
  const [hanyaBeda, setHanyaBeda] = useState(false);
  const [halaman, setHalaman] = useState(1);
  const [lokasi, setLokasi] = useState(null); // baris data yang dibuka di peta satelit
  const [siap, setSiap] = useState(false); // peta Leaflet sudah berdiri
  const [galatPeta, setGalatPeta] = useState("");
  const elPeta = useRef(null);
  const ref = useRef({});

  useEffect(() => {
    let aktif = true;
    getLuarLbsData(kodeModul).then((r) => aktif && setRows(r)).catch(() => aktif && setGalat(true));
    return () => { aktif = false; };
  }, [kodeModul]);

  const namaKab = useMemo(() => Object.fromEntries(wilayahs.filter((w) => w.level_wilayah === "kabkot").map((w) => [w.kode_wilayah, label(w)])), [wilayahs]);
  const titik = useMemo(() => (rows || []).filter((r) => r.latitude != null && r.longitude != null).map((r) => {
    const { minx, maxy, k, S } = PETA.proj;
    const x = (Number(r.longitude) - minx) * k * S, y = (maxy - Number(r.latitude)) * S;
    const tercatat = String(r.kode_wilayah).slice(0, 4), lokasiKab = kabDari(x, y);
    return { id: r.id, raw: r, nilai: Number(r.nilai_dinas) || 0, kelompok: r.kelompok, desa: r.wilayah_name, kecamatan: r.kecamatan, periode: r.periode_label, tercatat, lokasi: lokasiKab, sesuai: lokasiKab === tercatat };
  }), [rows]);

  const periodeList = [...new Set(titik.map((t) => t.periode))];
  const tampil = useMemo(() => titik.filter((t) => periode === "semua" || t.periode === periode), [titik, periode]);
  const maks = Math.max(...tampil.map((t) => t.nilai), 1);
  const luas = tampil.reduce((a, t) => a + t.nilai, 0);
  const beda = tampil.filter((t) => !t.sesuai).length;
  const perKab = useMemo(() => {
    const m = {};
    for (const t of tampil) {
      if (!m[t.tercatat]) m[t.tercatat] = { kode: t.tercatat, nama: namaKab[t.tercatat] || t.tercatat, n: 0, luas: 0, beda: 0 };
      m[t.tercatat].n += 1; m[t.tercatat].luas += t.nilai; m[t.tercatat].beda += t.sesuai ? 0 : 1;
    }
    return Object.values(m).sort((a, b) => b.luas - a.luas);
  }, [tampil, namaKab]);
  const aktif = tampil.find((t) => t.id === hover) || tampil.find((t) => t.id === dipilih);

  const daftar = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return tampil
      .filter((t) => (!kabPilih || t.tercatat === kabPilih) && (!hanyaBeda || !t.sesuai) && (!q || `${t.desa} ${t.kecamatan} ${t.kelompok}`.toLowerCase().includes(q)))
      .sort((a, b) => b.nilai - a.nilai);
  }, [tampil, kabPilih, hanyaBeda, cari]);
  const halamanAman = Math.min(halaman, Math.max(1, Math.ceil(daftar.length / UKURAN_HALAMAN)));
  const baris = daftar.slice((halamanAman - 1) * UKURAN_HALAMAN, halamanAman * UKURAN_HALAMAN);
  const buka = (t) => { setDipilih(t.id); setLokasi(t.raw); };
  const adaPeta = rows !== null && !galat && titik.length > 0;

  // Peta dibuat sekali ketika elemennya sudah ada: citra satelit Esri (sama dengan "Lihat Lokasi"), garis batas kab/kota, dan lapisan titik.
  useEffect(() => {
    if (!adaPeta || !elPeta.current) return undefined;
    let hidup = true, peta;
    Promise.all([loadLeaflet(), import("../../data/jabarKabkot.geo.json")]).then(([L, geo]) => {
      if (!hidup || !elPeta.current) return;
      peta = L.map(elPeta.current, { preferCanvas: true, scrollWheelZoom: true });
      L.tileLayer("https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics, and the GIS User Community',
        maxNativeZoom: 18, maxZoom: 19,
      }).addTo(peta);
      const kab = {};
      const batas = L.geoJSON(geo.default || geo, {
        style: () => GARIS_KAB,
        onEachFeature: (f, layer) => {
          kab[f.properties.kode] = layer;
          layer.bindTooltip(f.properties.nama, { sticky: true });
          layer.on("click", () => { setKabPilih((k) => (k === f.properties.kode ? null : f.properties.kode)); setHalaman(1); });
        },
      }).addTo(peta);
      peta.fitBounds(batas.getBounds(), { padding: [10, 10] });
      ref.current = { L, peta, kab, batas, titik: L.layerGroup().addTo(peta) };
      window.setTimeout(() => peta.invalidateSize(), 0);
      setSiap(true);
    }).catch((e) => hidup && setGalatPeta(e.message || "Peta tidak dapat ditampilkan."));
    return () => { hidup = false; peta?.remove(); ref.current = {}; setSiap(false); };
  }, [adaPeta]);

  // Titik digambar ulang saat periode, filter kab/kota, atau pilihan berubah (ukuran lingkaran dalam piksel, menurut luas).
  useEffect(() => {
    const { L, titik: grup } = ref.current;
    if (!siap || !grup) return;
    grup.clearLayers();
    [...tampil].sort((a, b) => b.nilai - a.nilai).forEach((t) => {
      const redup = kabPilih && t.tercatat !== kabPilih, dipilihIni = t.id === dipilih;
      const m = L.circleMarker([Number(t.raw.latitude), Number(t.raw.longitude)], {
        radius: 3 + Math.sqrt(t.nilai / maks) * 9 + (dipilihIni ? 2 : 0), color: dipilihIni ? "#fde047" : "#ffffff", weight: dipilihIni ? 3 : 1,
        fillColor: t.sesuai ? WARNA.sesuai : WARNA.beda, fillOpacity: redup ? 0.15 : 0.85, opacity: redup ? 0.3 : 1,
      });
      m.bindTooltip(`${t.desa}: ${fmt(t.nilai, 1)} ha`);
      m.on("mouseover", () => setHover(t.id)); m.on("mouseout", () => setHover(null));
      m.on("click", () => setDipilih((d) => (d === t.id ? null : t.id)));
      m.addTo(grup);
    });
  }, [siap, tampil, kabPilih, dipilih, maks]);

  // Garis kab/kota terpilih ditebalkan dan peta diarahkan ke sana.
  useEffect(() => {
    const { peta, kab, batas } = ref.current;
    if (!siap || !peta) return;
    Object.entries(kab).forEach(([kode, layer]) => layer.setStyle(kode === kabPilih ? GARIS_PILIH : GARIS_KAB));
    if (kabPilih && kab[kabPilih]) peta.fitBounds(kab[kabPilih].getBounds(), { padding: [30, 30], maxZoom: 12 });
    else peta.fitBounds(batas.getBounds(), { padding: [10, 10] });
  }, [siap, kabPilih]);

  if (galat) return <p role="alert" className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">Titik Luas Tanam Luar LBS tidak dapat dimuat.</p>;
  if (rows === null) return <p className="mt-6 text-sm text-slate-500">Memuat titik Luas Tanam Luar LBS…</p>;
  if (!titik.length) return <p className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">Belum ada titik Luas Tanam Luar LBS yang diinput Dinas.</p>;

  return (
    <div className="mt-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Titik lokasi Luas Tanam di Luar Lahan Baku Sawah (LBS) yang diinput Dinas. Ukuran lingkaran menurut luas (ha); terbesar {fmt(maks, 1)} ha. Peta bisa digeser dan di-zoom; garis putih adalah batas kab/kota, klik untuk menyaring.
      </p>
      <label className="mt-3 block text-sm font-medium text-slate-600 dark:text-slate-300 sm:max-w-sm">Periode
        <select className={`${selectCls} mt-1`} value={periode} onChange={(e) => { setPeriode(e.target.value); setDipilih(null); setKabPilih(null); setHalaman(1); }}>
          <option value="semua">Semua periode ({titik.length} titik)</option>
          {periodeList.map((p) => <option key={p} value={p}>{p} ({titik.filter((t) => t.periode === p).length} titik)</option>)}
        </select>
      </label>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="relative isolate z-0 h-[420px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-[540px] dark:border-slate-700 dark:bg-slate-800">
          <div ref={elPeta} className="h-full w-full" role="application" aria-label="Peta satelit titik Luas Tanam Luar LBS" />
          {!siap && !galatPeta && <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">Memuat peta satelit…</div>}
          {galatPeta && <div role="alert" className="absolute inset-x-4 bottom-4 rounded-xl bg-white/95 p-3 text-sm text-red-700 shadow dark:bg-slate-900/95 dark:text-red-300">{galatPeta}</div>}
        </div>

        <div className="space-y-4">
          <div className="min-h-[104px] rounded-2xl bg-slate-50 p-4 dark:bg-slate-800" aria-live="polite">
            {aktif ? (
              <>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{aktif.kelompok || "Tanpa nama kelompok"} · {fmt(aktif.nilai, 1)} ha</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Desa/kel. {aktif.desa}, kec. {aktif.kecamatan || "–"}, {namaKab[aktif.tercatat] || aktif.tercatat} · {aktif.periode}</p>
                {!aktif.sesuai && <p className="mt-1 text-sm font-medium text-amber-700 dark:text-amber-300">Koordinat berada di {namaKab[aktif.lokasi] || "luar peta Jawa Barat"}, berbeda dengan wilayah tercatat. Perlu dicek koordinat atau kode wilayahnya.</p>}
                <button type="button" onClick={() => buka(aktif)} className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"><MapPinned size={14} aria-hidden="true" />Lihat lokasi di peta satelit</button>
              </>
            ) : <p className="text-sm text-slate-500 dark:text-slate-400">Arahkan kursor atau klik sebuah titik untuk melihat kelompok, desa, dan luasnya.</p>}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Titik", fmt(tampil.length)], ["Luas", `${fmt(luas, 1)} ha`], ["Kab/kota", fmt(perKab.length)]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800"><p className="text-[11px] text-slate-500 dark:text-slate-400">{k}</p><p className="text-base font-bold text-slate-800 dark:text-slate-100">{v}</p></div>
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <li className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full" style={{ background: WARNA.sesuai }} />Koordinat sesuai kab/kota tercatat <b>({tampil.length - beda})</b></li>
            <li className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full" style={{ background: WARNA.beda }} />Koordinat di kab/kota lain <b>({beda})</b></li>
          </ul>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-slate-700 dark:text-slate-200">
              <thead className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-700"><tr><th className="py-1.5">Kab/kota (tercatat)</th><th className="py-1.5 text-right">Titik</th><th className="py-1.5 text-right">Luas (ha)</th><th className="hidden py-1.5 text-right sm:table-cell">Koordinat di luar</th></tr></thead>
              <tbody>
                {perKab.slice(0, 8).map((x) => (
                  <tr key={x.kode} onClick={() => { setKabPilih(x.kode === kabPilih ? null : x.kode); setHalaman(1); }} className={`cursor-pointer border-b border-slate-100 dark:border-slate-800 ${x.kode === kabPilih ? "bg-emerald-50 dark:bg-emerald-950" : ""}`}>
                    <td className="py-1.5 font-medium">{x.nama}</td>
                    <td className="py-1.5 text-right tabular-nums">{fmt(x.n)}</td>
                    <td className="py-1.5 text-right tabular-nums">{fmt(x.luas, 1)}</td>
                    <td className="hidden py-1.5 text-right tabular-nums sm:table-cell">{x.beda ? fmt(x.beda) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Delapan kab/kota dengan luas terbesar; klik baris (atau wilayahnya di peta) untuk menyorot dan menyaring daftar di bawah. Garis batas disederhanakan, jadi titik dekat batas bisa tampak berada di kab/kota tetangga. {perKab.length > 8 ? `${perKab.length - 8} lainnya ada di daftar dan halaman Luar LBS.` : ""}</p>
          <Link to={`/modul/${kodeModul}/luar-lbs`} className="inline-block text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Buka halaman Luar LBS →</Link>
        </div>
      </div>

      <div className="mt-8">
        <h4 className="text-base font-bold text-slate-800 dark:text-slate-100">Daftar titik Luas Tanam Luar LBS <span className="font-medium text-slate-500">({fmt(daftar.length)})</span></h4>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input type="search" value={cari} onChange={(e) => { setCari(e.target.value); setHalaman(1); }} placeholder="Cari desa, kecamatan, atau kelompok" aria-label="Cari di daftar" className={`${selectCls} sm:max-w-xs`} />
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><input type="checkbox" checked={hanyaBeda} onChange={(e) => { setHanyaBeda(e.target.checked); setHalaman(1); }} className="h-4 w-4 accent-emerald-600" />Hanya koordinat di kab/kota lain ({beda})</label>
          {kabPilih && <button type="button" onClick={() => { setKabPilih(null); setHalaman(1); }} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{namaKab[kabPilih] || kabPilih} ✕</button>}
        </div>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm text-slate-700 dark:text-slate-200">
            <thead className="bg-emerald-700 text-left text-white"><tr><th className="px-3 py-2.5">Kelurahan/desa</th><th className="hidden px-3 py-2.5 sm:table-cell">Kelompok</th><th className="px-3 py-2.5 text-right">Luas (ha)</th><th className="hidden px-3 py-2.5 md:table-cell">Periode</th><th className="px-3 py-2.5 text-center">Lokasi</th></tr></thead>
            <tbody>
              {baris.map((t) => (
                <tr key={t.id} onClick={() => buka(t)} className={`cursor-pointer border-b border-slate-100 hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:bg-slate-800 ${t.id === dipilih ? "bg-emerald-50 dark:bg-emerald-950" : ""}`}>
                  <td className="px-3 py-2.5">
                    <p className="font-semibold">{t.desa}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Kec. {t.kecamatan || "–"} · {namaKab[t.tercatat] || t.tercatat}{!t.sesuai && <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800" title={`Koordinat berada di ${namaKab[t.lokasi] || "luar peta Jawa Barat"}`}>perlu dicek</span>}</p>
                    <p className="text-xs text-slate-500 sm:hidden dark:text-slate-400">{t.kelompok || "—"}</p>
                  </td>
                  <td className="hidden px-3 py-2.5 sm:table-cell">{t.kelompok || "—"}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{fmt(t.nilai, 1)}</td>
                  <td className="hidden px-3 py-2.5 md:table-cell">{t.periode}</td>
                  <td className="px-3 py-2.5 text-center"><button type="button" aria-label={`Lihat lokasi ${t.desa} di peta satelit`} onClick={(e) => { e.stopPropagation(); buka(t); }} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-emerald-950 dark:text-emerald-300"><MapPinned size={14} aria-hidden="true" /><span className="hidden sm:inline">Lihat lokasi</span></button></td>
                </tr>
              ))}
              {!baris.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-500">Tidak ada titik yang cocok dengan pencarian atau filter ini.</td></tr>}
            </tbody>
          </table>
        </div>
        <TablePagination totalItems={daftar.length} currentPage={halamanAman} pageSize={UKURAN_HALAMAN} onPageChange={setHalaman} />
      </div>

      <MapLocationModal item={lokasi} onClose={() => setLokasi(null)} />
    </div>
  );
}
