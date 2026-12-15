import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, BarChart3, Database, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Wheat } from "lucide-react";
import AnimasiLatar from "../components/AnimasiLatar";
import { login } from "../services/authService";
import ThemeToggle from "../components/ThemeToggle";
import { useTheme } from "../components/ThemeContext";

// Merek sama dengan Navbar aplikasi supaya halaman login terasa satu keluarga dengan halaman lain.
function Brand() {
  return (
    <a href="/" aria-label="DBSync beranda" className="inline-flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><Wheat size={20} aria-hidden="true" /></span>
      <span>
        <b className="block text-left text-lg text-slate-800 dark:text-slate-100">DBSync</b>
        <small className="whitespace-nowrap text-slate-500 dark:text-slate-400">Monitoring Data BPS dan Dinas</small>
      </span>
    </a>
  );
}

const features = [
  { icon: Database, title: "Integrasi Data", description: "Menghubungkan data BPS dan Dinas." },
  { icon: BarChart3, title: "Perbandingan Statistik", description: "Mengidentifikasi kesesuaian dan perbedaan data." },
  { icon: ShieldCheck, title: "Validasi dan Akuntabilitas", description: "Mendokumentasikan alasan setiap perbedaan." },
];

const kartu = "rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-8";

// Penjelasan aplikasi sebagai kartu biasa, setara dengan kartu login (bukan panel hero).
function TentangAplikasi() {
  return (
    <section className={`${kartu} flex flex-col justify-center`}>
      <h2 className="text-xl font-bold tracking-tight text-slate-800 dark:text-slate-100">Menyatukan data, menyelaraskan informasi</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
        DBSync (Dinas BPS Synchronize) adalah wadah kolaborasi BPS dan Dinas untuk membandingkan, memvalidasi, serta menjaga konsistensi data statistik sektoral.
      </p>
      <ul className="mt-6 space-y-4">
        {features.map(({ icon: Icon, title, description }) => (
          <li className="flex items-start gap-3" key={title}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon size={20} aria-hidden="true" /></span>
            <span>
              <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</span>
              <span className="mt-0.5 block text-sm leading-5 text-slate-500 dark:text-slate-400">{description}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LoginField({ id, label, type = "text", icon: Icon, value, onChange, placeholder, autoComplete, trailing }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</label>
      <div className="relative">
        <Icon size={18} aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
        <input
          id={id} type={type} autoComplete={autoComplete} required value={value}
          onChange={onChange} placeholder={placeholder}
          className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-600/15 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-emerald-400 dark:focus:bg-slate-800 dark:focus:ring-emerald-400/20"
        />
        {trailing}
      </div>
    </div>
  );
}

function LoginForm() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await login(email.trim(), password);
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.detail || "Email atau password tidak sesuai. Silakan coba kembali.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100">Masuk</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">Masuk ke akun DBSync untuk mengakses dashboard dan monitoring data.</p>
      </div>

      {error && <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"><AlertCircle size={19} aria-hidden="true" className="mt-0.5 shrink-0" /><p className="text-sm leading-5">{error}</p></div>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <LoginField id="email" label="Email" icon={Mail} value={email} autoComplete="username" placeholder="nama@bps.go.id" onChange={(event) => { setEmail(event.target.value); setError(""); }} />
        <LoginField
          id="password" label="Password" icon={LockKeyhole} type={showPassword ? "text" : "password"}
          value={password} autoComplete="current-password" placeholder="Masukkan password"
          onChange={(event) => { setPassword(event.target.value); setError(""); }}
          trailing={<button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"} className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-600 transition hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-300 dark:hover:text-white"><span className="sr-only">{showPassword ? "Sembunyikan password" : "Tampilkan password"}</span>{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>}
        />
        <button type="submit" disabled={loading} className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Memproses...</> : <>Masuk<ArrowRight size={17} aria-hidden="true" className="transition-transform group-hover:translate-x-1" /></>}
        </button>
      </form>
    </>
  );
}

export default function Login() {
  const { theme, setTheme } = useTheme();

  return (
    <main className={theme === "dark" ? "dark min-h-screen bg-[#0f172a] text-slate-100" : "min-h-screen bg-slate-50 text-slate-900"}>
      <AnimasiLatar />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center gap-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <Brand />
          <div className="shrink-0 whitespace-nowrap"><ThemeToggle compact theme={theme} onToggle={() => setTheme((current) => current === "dark" ? "light" : "dark")} /></div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="order-2 grid lg:order-1"><TentangAplikasi /></div>
          <section className={`${kartu} order-1 lg:order-2`}>
            <LoginForm />
          </section>
        </div>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Sistem Monitoring dan Sinkronisasi Data · Badan Pusat Statistik Jawa Barat · 2026
        </p>
      </div>
    </main>
  );
}
