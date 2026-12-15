// Memuat Leaflet dari CDN sekali saja (sama dengan yang dipakai MapLocationModal); tanpa paket npm baru.
let leafletPromise;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet-style="true"]')) {
      const style = document.createElement("link");
      style.rel = "stylesheet";
      style.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      style.dataset.leafletStyle = "true";
      document.head.appendChild(style);
    }
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.onload = () => (window.L ? resolve(window.L) : reject(new Error("Leaflet tidak tersedia.")));
    script.onerror = () => reject(new Error("Leaflet gagal dimuat. Periksa koneksi internet."));
    document.body.appendChild(script);
  }).catch((error) => { leafletPromise = undefined; throw error; });
  return leafletPromise;
}
