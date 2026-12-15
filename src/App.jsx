import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import Login from "./pages/Login";
import DashboardModul from "./pages/DashboardModul";
import DashboardHortikultura from "./pages/DashboardHortikultura";
import PerbandinganModul from "./pages/PerbandinganModul";
import LuarLbs from "./pages/module/LuarLbs";
import NotFound from "./pages/NotFound";
import ProtectedLayout from "./components/layout/ProtectedLayout";
import ModuleHome from "./pages/ModuleHome";
import { ThemeProvider } from "./components/ThemeContext";
import AdminManagement from "./pages/AdminManagement";
import OperatorImport from "./pages/OperatorImport";

const NAMA_MODUL = { PAD: "Padi", HOR: "Hortikultura", JAG: "Jagung" };

// Judul tab browser mengikuti halaman yang dibuka.
function judulDari(path) {
  const p = path.split("/").filter(Boolean);
  if (!p.length) return "Pilih Modul";
  if (p[0] === "login") return "Masuk";
  if (p[0] === "admin") return "Manajemen";
  if (p[0] === "import") return "Impor Data";
  if (p[0] === "modul" && p[1]) {
    const modul = NAMA_MODUL[p[1]] || p[1];
    return p[2] === "luar-lbs" ? `Luar LBS ${modul}` : p[2] === "perbandingan" ? `Perbandingan ${modul}` : modul;
  }
  return "Halaman Tidak Ditemukan";
}

function JudulHalaman() {
  const { pathname } = useLocation();
  useEffect(() => { document.title = `${judulDari(pathname)} · DBSync`; }, [pathname]);
  return null;
}

export default function App() {
  return <ThemeProvider><BrowserRouter><JudulHalaman /><Routes>
    <Route path="/login" element={<Login />} />
    <Route element={<ProtectedLayout />}>
      <Route path="/" element={<ModuleHome />} />
      <Route path="/admin" element={<AdminManagement />} />
      <Route path="/import" element={<OperatorImport />} />
      <Route path="/modul/HOR" element={<DashboardHortikultura />} />
      <Route path="/modul/:kodeModul" element={<DashboardModul />} />
      <Route path="/modul/PAD/luar-lbs" element={<LuarLbs />} />
    <Route path="/modul/:kode_modul/perbandingan/:kode_variabel?" element={<PerbandinganModul />} />
    </Route>
    <Route path="*" element={<NotFound />} />
  </Routes></BrowserRouter></ThemeProvider>;
}
