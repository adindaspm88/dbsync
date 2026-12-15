import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { BarChart3, CalendarDays, MapPinned, Package, Sprout, Wheat } from "lucide-react";
import { getDashboardData, getLookups, getModules, getModuleVariables } from "../services/dashboardService";
import CardProgress from "../components/charts/CardProgress";
import FilterCard from "../components/filters/FilterCard";
import VariableGroupCharts from "../components/charts/VariableGroupCharts";
import SelisihDaerah from "../components/charts/SelisihDaerah";
import { fmtPct, statusSelisih } from "../utils/selisih";

const tones = { emerald: "text-emerald-700 bg-emerald-100", blue: "text-blue-700 bg-blue-100" };
const ikonKartu = (kode) => (kode.startsWith("LP_") ? Wheat : kode.startsWith("LT_") ? Sprout : kode.startsWith("PRD_") ? Package : BarChart3);
const padiGroups = [
  { title: "Luas Panen dan Tanam", codes: ["LP_PADI", "LT_PADI", "LT_LLBS"] },
  { title: "Produksi", codes: ["PRD_PADI", "PRD_GKG", "PRD_STR"] },
];
const jagungGroups = [
  { title: "Luas Panen", codes: ["LP_JAG_HIJ", "LP_JAG_MD", "LP_JAG"] },
  { title: "Produksi", codes: ["PR_JAG_TPK", "PR_JAG_PK28", "PR_JAG_PK14"] },
];

export default function DashboardModul() {
  const { kodeModul } = useParams();
  const [moduleInfo, setModuleInfo] = useState(null);
  const [variables, setVariables] = useState([]);
  const [lookups, setLookups] = useState({ wilayahs: [], periodes: [] });
  const [data, setData] = useState([]);
  const [selectedRegion, setSelectedRegion] = useState("All");
  const [selectedYear, setSelectedYear] = useState("");
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getModules(), getModuleVariables(kodeModul), getLookups()])
      .then(([modules, moduleVariables, lookup]) => {
        if (!active) return;
        setModuleInfo(modules.find((item) => item.kode === kodeModul) || null);
        setVariables(moduleVariables);
        setLookups(lookup);
        setSelectedRegion("All");
        const availableYears = lookup.periodes.map((period) => Number(period.tahun)).filter(Number.isFinite);
        setSelectedYear(availableYears.length ? String(Math.max(...availableYears)) : "");
      })
      .catch(() => { if (active) setError("Data modul tidak dapat dimuat. Pastikan backend berjalan."); });
    return () => { active = false; };
  }, [kodeModul]);

  useEffect(() => {
    if (!selectedYear) return undefined;
    let active = true;
    setLoadingData(true);
    setError("");
    getDashboardData(kodeModul, Number(selectedYear), selectedRegion && selectedRegion !== "All" ? Number(selectedRegion) : undefined)
      .then((rows) => { if (active) setData(rows); })
      .catch(() => { if (active) setError("Data dashboard tidak dapat dimuat."); })
      .finally(() => { if (active) setLoadingData(false); });
    return () => { active = false; };
  }, [kodeModul, selectedYear, selectedRegion]);

  const years = [...new Set(lookups.periodes.map((period) => Number(period.tahun)))].sort((a, b) => b - a);
  const regions = lookups.wilayahs
    .filter((region) => ["provinsi", "kabkot"].includes(region.level_wilayah))
    .map((region) => ({ value: String(region.id), label: region.nama_wilayah }));
  const currentRegionName = regions.find((region) => region.value === selectedRegion)?.label || "Semua Wilayah";

  const latestCards = useMemo(() => {
    const latest = new Map();
    const sorted = [...data].sort((a, b) => Number(b.periode_id) - Number(a.periode_id));
    for (const row of sorted) if (!latest.has(row.variabel_id)) latest.set(row.variabel_id, row);
    return [...latest.values()].filter((row) => !["LT_LLBS", "L_LBS"].includes(row.kode));
  }, [data]);

  const groups = useMemo(() => {
    if (kodeModul === "PAD") return padiGroups;
    if (kodeModul === "JAG") return jagungGroups;
    return [{ title: "Perbandingan Variabel", codes: variables.map((variable) => variable.kode) }];
  }, [kodeModul, variables]);

  const seriKartu = (kode) => data.filter((row) => row.kode === kode && row.jenis_periode === "bulanan").sort((a, b) => a.periode_id - b.periode_id).map((row) => Number(row.total_bps) || null);
  const angka = (v) => Number(v).toLocaleString("id-ID");
  const ringkasan = kodeModul === "PAD" ? latestCards.filter((row) => ["LP_PADI", "PRD_PADI"].includes(row.kode)).map((row) => {
    const st = statusSelisih(row.total_bps, row.total_dinas);
    const bps = st.kurang === "bps" || st.kurang === "keduanya" ? "BPS belum ada" : `BPS ${angka(row.total_bps)} ${row.satuan}`;
    const dinas = st.kurang === "dinas" || st.kurang === "keduanya" ? "Dinas belum melapor" : `Dinas ${angka(row.total_dinas)} ${row.satuan}${st.pct != null ? ` (selisih ${fmtPct(st.pct)})` : ""}`;
    return `${row.nama} ${row.periode_label}: ${bps}, ${dinas}.`;
  }) : [];
  const theme = moduleInfo?.kode_indikator === "EKO" ? "blue" : "emerald";
  const color = kodeModul === "PAD" || kodeModul === "JAG" ? "#ea580c" : theme === "blue" ? "#2563eb" : "#059669";
  if (!moduleInfo && !error) return <div className="p-10 text-center text-slate-500">Memuat modul…</div>;

  return (
    <div className="space-y-5">
      {error && <div role="alert" className="rounded-2xl bg-amber-50 p-4 text-amber-800">{error}</div>}
      <header className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3"><div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tones[theme]}`}><Wheat size={24}/></div><div><h2 className="text-left text-2xl font-bold text-slate-800 dark:text-slate-100">{moduleInfo?.nama}</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{moduleInfo?.deskripsi}</p></div></div>
            {kodeModul === "PAD" && <Link to={`/modul/${kodeModul}/luar-lbs`} className="self-start rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">Luas Tanam Luar LBS</Link>}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300"><span className="inline-flex items-center gap-2"><CalendarDays size={16}/>{selectedYear || "—"}</span><span className="inline-flex items-center gap-2"><MapPinned size={16}/>{currentRegionName}</span></div>
      </header>

      <FilterCard
        selectedVariable="All"
        setSelectedVariable={() => {}}
        selectedRegion={selectedRegion}
        setSelectedRegion={setSelectedRegion}
        selectedYear={selectedYear}
        setSelectedYear={(year) => setSelectedYear(String(year))}
        regions={regions}
        years={years}
        showVariable={false}
      />

      {ringkasan.length > 0 && (
        <div className="rounded-3xl bg-emerald-50 p-5 text-slate-700 dark:bg-emerald-950 dark:text-emerald-100">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Ringkasan</p>
          <ul className="mt-1 space-y-1 text-base leading-relaxed">{ringkasan.map((k) => <li key={k}>{k}</li>)}</ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {latestCards.map((row) => <CardProgress key={row.variabel_id} title={row.nama} nilaiBps={row.total_bps} nilaiDinas={row.total_dinas} labelPeriode={row.periode_label} tahun={row.tahun} satuan={row.satuan} color={color} icon={ikonKartu(row.kode)} seri={seriKartu(row.kode)} moduleCode={kodeModul} variableCode={row.kode}/>)}
      </div>

      {["PAD", "JAG"].includes(kodeModul) && !loadingData && <SelisihDaerah kodeModul={kodeModul} variables={variables} data={data} wilayahs={lookups.wilayahs} periodes={lookups.periodes} tahun={selectedYear} />}

      {loadingData
        ? <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-slate-500">Memuat grafik…</div>
        : <div className="space-y-6">{groups.filter((group) => group.codes.some((code) => variables.some((variable) => variable.kode === code))).map((group) => <VariableGroupCharts key={group.title} group={group} data={data} variables={variables}/>)}</div>}
    </div>
  );
}
