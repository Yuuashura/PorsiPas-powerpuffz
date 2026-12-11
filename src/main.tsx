import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import type { DashboardData } from "../shared/contracts";
import { PageState } from "./components/page-state";
import { ClosingPage } from "./features/closing/closing-page";
import { Dashboard } from "./features/dashboard/dashboard";
import { DryingPage } from "./features/drying/drying-page";
import { ForecastPage } from "./features/forecast/forecast-page";
import { InventoryPage } from "./features/inventory/inventory-page";
import { MorningPage } from "./features/operations/morning-page";
import { SalesPage } from "./features/operations/sales-page";
import { PlanningPage } from "./features/planning/planning-page";
import { ProductionPage } from "./features/production/production-page";
import { useApiData } from "./lib/api";
import { formatDate } from "./lib/format";
import "./styles.css";

const pageTitles: Record<string, string> = {
  "/": "Produksi hari ini",
  "/stok-pagi": "Periksa stok pagi",
  "/perkiraan": "Perkiraan permintaan",
  "/rencana-produksi": "Rencana produksi",
  "/persediaan": "Persediaan bahan baku",
  "/produksi": "Konfirmasi produksi",
  "/penjualan": "Penjualan hari ini",
  "/tutup-hari": "Tutup hari",
  "/roti-kering": "Roti kering",
};

function App() {
  const { data, error, reload } = useApiData<DashboardData>("/api/dashboard");
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${pageTitles[pathname] ?? "Halaman tidak ditemukan"} · PorsiPas`;
  }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Lewati ke konten</a>
      <aside className="sidebar">
        <Link to="/" className="brand" aria-label="PorsiPas, dasbor">
          <span className="brand-mark" aria-hidden="true" />
          <span>PorsiPas</span>
        </Link>
        <div className="workspace">
          <strong>{data?.bakeryName ?? "Bakery"}</strong>
          <span>Ruang kerja demo</span>
        </div>
        <nav className="navigation" aria-label="Menu utama">
          <NavLink to="/" end><span className="nav-icon nav-icon--dashboard" aria-hidden="true" />Dasbor</NavLink>
          <NavLink to="/stok-pagi"><span className="nav-icon nav-icon--closing" aria-hidden="true" />Periksa stok</NavLink>
          <NavLink to="/perkiraan"><span className="nav-icon nav-icon--production" aria-hidden="true" />Perkiraan</NavLink>
          <NavLink to="/rencana-produksi"><span className="nav-icon nav-icon--sales" aria-hidden="true" />Rencana produksi</NavLink>
          <NavLink to="/produksi"><span className="nav-icon nav-icon--production" aria-hidden="true" />Produksi</NavLink>
          <NavLink to="/penjualan"><span className="nav-icon nav-icon--sales" aria-hidden="true" />Penjualan</NavLink>
          <NavLink to="/tutup-hari"><span className="nav-icon nav-icon--closing" aria-hidden="true" />Tutup hari</NavLink>
          <NavLink to="/roti-kering"><span className="nav-icon nav-icon--drying" aria-hidden="true" />Roti kering</NavLink>
          <NavLink to="/persediaan"><span className="nav-icon nav-icon--dashboard" aria-hidden="true" />Persediaan</NavLink>
        </nav>
        <p className="demo-mark">Data simulasi</p>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <span>Operasional bakery</span>
          <div className="topbar__meta">
            {data?.businessDate && <time dateTime={data.businessDate}>{formatDate(data.businessDate)}</time>}
            <span className="avatar" aria-hidden="true">DU</span>
          </div>
        </header>

        <main className="content" id="main-content" tabIndex={-1}>
          <Routes>
            <Route path="/" element={data && !error
              ? <Dashboard data={data} /> : <PageState error={error} retry={reload} />} />
            <Route path="/roti-kering" element={<DryingPage onSaved={reload} />} />
            <Route path="/stok-pagi" element={<MorningPage onSaved={reload} />} />
            <Route path="/perkiraan" element={<ForecastPage onSaved={reload} />} />
            <Route path="/rencana-produksi" element={<PlanningPage onSaved={reload} />} />
            <Route path="/persediaan" element={<InventoryPage />} />
            <Route path="/produksi" element={<ProductionPage onSaved={reload} />} />
            <Route path="/penjualan" element={<SalesPage onSaved={reload} />} />
            <Route path="/tutup-hari" element={<ClosingPage onNextDay={reload} />} />
            <Route path="*" element={<div className="state-panel"><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke dasbor</Link></div>} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Elemen utama PorsiPas tidak ditemukan.");

createRoot(root).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
