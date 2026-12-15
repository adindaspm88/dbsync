import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useLocation } from "react-router-dom";

// Latar bergerak bertema pertanian: gumpalan warna, bukit sawah yang bergeser, daun tertiup angin, bulir padi jatuh, dan serbuk berkilau.
// Ringan (±30 fps); berhenti saat tab tidak aktif, mengikuti "kurangi gerak" di sistem, dan bisa dimatikan pengguna.
const HIJAU = [16, 185, 129], LIME = [132, 204, 22], EMAS = [245, 158, 11];
const BUKIT = "M0 70 C 200 20 400 110 600 62 S 1000 20 1200 66 S 1400 90 1440 70 L1440 160 L0 160 Z";
const rand = (a, b) => a + Math.random() * (b - a);

export default function AnimasiLatar() {
  const ref = useRef(null);
  // Daun, bulir, dan serbuk hanya di login dan halaman depan; halaman kerja cukup gumpalan warna dan bukit yang halus.
  const { pathname } = useLocation();
  const partikel = pathname === "/" || pathname === "/login";
  const [nyala, setNyala] = useState(() => { try { return localStorage.getItem("latar") !== "mati"; } catch { return true; } });
  const [kurangi] = useState(() => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => { try { localStorage.setItem("latar", nyala ? "nyala" : "mati"); } catch { /* abaikan */ } }, [nyala]);

  useEffect(() => {
    if (!nyala || kurangi || !partikel || !ref.current) return undefined;
    const cv = ref.current, ctx = cv.getContext("2d");
    let w = 0, h = 0, daun = [], bulir = [], serbuk = [], raf = 0, last = 0, mx = -999, my = -999;

    function ukur() {
      const dpr = Math.min(devicePixelRatio || 1, 1.5), kecil = innerWidth < 700;
      w = innerWidth; h = innerHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      daun = Array.from({ length: kecil ? 8 : Math.min(22, Math.max(10, Math.round(w * h / 60000))) }, () => ({ x: rand(0, w), y: rand(0, h), s: rand(10, 26), r: rand(0, 6.28), vr: rand(-0.012, 0.012), vx: rand(0.15, 0.5), vy: rand(-0.12, 0.12), f: rand(0, 6.28), warna: Math.random() < 0.6 ? HIJAU : LIME }));
      bulir = Array.from({ length: kecil ? 8 : 18 }, () => ({ x: rand(0, w), y: rand(0, h), s: rand(4, 8), r: rand(0, 6.28), vr: rand(-0.02, 0.02), v: rand(0.25, 0.6), f: rand(0, 6.28) }));
      serbuk = Array.from({ length: kecil ? 12 : 30 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(1, 2.6), k: rand(0, 6.28), ks: rand(0.02, 0.05) }));
    }

    function gambarDaun(d, a) {
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.r);
      ctx.beginPath(); ctx.moveTo(0, -d.s); ctx.quadraticCurveTo(d.s * 0.85, -d.s * 0.2, 0, d.s); ctx.quadraticCurveTo(-d.s * 0.85, -d.s * 0.2, 0, -d.s);
      ctx.fillStyle = `rgba(${d.warna},${a})`; ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, a * 1.2)})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -d.s * 0.8); ctx.lineTo(0, d.s * 0.8); ctx.stroke();
      ctx.restore();
    }

    function bingkai(t) {
      raf = requestAnimationFrame(bingkai);
      if (t - last < 33) return;
      last = t; ctx.clearRect(0, 0, w, h);
      const gelap = document.documentElement.classList.contains("dark"), aDaun = gelap ? 0.28 : 0.32, aBulir = gelap ? 0.4 : 0.5;
      for (const d of daun) { // tertiup angin, menghindari kursor
        d.f += 0.01; d.x += d.vx + Math.sin(d.f) * 0.35; d.y += d.vy + Math.cos(d.f * 0.8) * 0.2; d.r += d.vr;
        const dx = d.x - mx, dy = d.y - my, d2 = dx * dx + dy * dy;
        if (d2 < 14400) { const k = Math.sqrt(d2) || 1; d.x += (dx / k) * 1.2; d.y += (dy / k) * 1.2; d.r += 0.03; }
        if (d.x > w + 40) { d.x = -40; d.y = rand(0, h); }
        if (d.y < -40) d.y = h + 40; else if (d.y > h + 40) d.y = -40;
        gambarDaun(d, aDaun);
      }
      for (const b of bulir) { // bulir padi jatuh pelan
        b.f += 0.012; b.y += b.v; b.x += Math.sin(b.f) * 0.5; b.r += b.vr;
        if (b.y > h + 20) { b.y = -20; b.x = rand(0, w); }
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r);
        ctx.beginPath(); ctx.ellipse(0, 0, b.s * 0.45, b.s, 0, 0, 6.2832); ctx.fillStyle = `rgba(${EMAS},${aBulir})`; ctx.fill();
        ctx.restore();
      }
      for (const s of serbuk) { // serbuk sari berkilau
        s.k += s.ks; const k = 0.5 + 0.5 * Math.sin(s.k);
        ctx.fillStyle = `rgba(${LIME},${0.4 * k})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
      }
    }

    const mulai = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(bingkai); };
    const onVisible = () => (document.hidden ? cancelAnimationFrame(raf) : mulai());
    const onMove = (e) => { mx = e.clientX; my = e.clientY; };
    const onLeave = () => { mx = my = -999; };
    ukur(); mulai();
    addEventListener("resize", ukur); addEventListener("pointermove", onMove, { passive: true }); addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", ukur); removeEventListener("pointermove", onMove); removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [nyala, kurangi, partikel]);

  return (
    <>
      <div aria-hidden="true" className={`latar-anim ${nyala ? "" : "latar-mati"}`}>
        <i className="latar-blob lb1" /><i className="latar-blob lb2" /><i className="latar-blob lb3" />
        <div className="latar-bukit">
          {["h3", "h2", "h1"].map((k) => (
            <svg key={k} className={k} viewBox="0 0 2880 160" preserveAspectRatio="none"><path d={BUKIT} /><path transform="translate(1440 0)" d={BUKIT} /></svg>
          ))}
        </div>
        {nyala && !kurangi && partikel && <canvas ref={ref} className="latar-canvas" />}
      </div>
      <button
        type="button" onClick={() => setNyala((v) => !v)} aria-pressed={!nyala}
        aria-label={nyala ? "Matikan animasi latar" : "Nyalakan animasi latar"} title={nyala ? "Matikan animasi latar" : "Nyalakan animasi latar"}
        className="latar-tombol fixed bottom-4 left-4 z-50 rounded-full bg-white/90 p-2 text-slate-600 shadow ring-1 ring-slate-200 hover:text-emerald-700 dark:bg-slate-800/90 dark:text-slate-200 dark:ring-slate-600"
      >
        {nyala ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      </button>
    </>
  );
}
