import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import type { DashboardData } from "../shared/contracts";
import type { Workspace } from "../shared/workspace";
import { PageState } from "./components/page-state";
import { ClosingPage } from "./features/closing/closing-page";
import { CatalogPage } from "./features/catalog/catalog-page";
import { ProductPage } from "./features/catalog/product-page";
import { Dashboard } from "./features/dashboard/dashboard";
import { DryingPage } from "./features/drying/drying-page";
import { ForecastPage } from "./features/forecast/forecast-page";
import { InventoryPage } from "./features/inventory/inventory-page";
import { MorningPage } from "./features/operations/morning-page";
import { SalesPage } from "./features/operations/sales-page";
import { PlanningPage } from "./features/planning/planning-page";
import { ProductionPage } from "./features/production/production-page";
import { ReportsPage } from "./features/reports/reports-page";
import { AccessPage } from "./features/workspace/access-page";
import { ProfilePage } from "./features/workspace/profile-page";
import { useApiData } from "./lib/api";
import { formatDate } from "./lib/format";
import "./styles.css";

const pageTitles: Record<string, string> = {
  "/": "Produksi hari ini",
  "/stok-pagi": "Periksa stok pagi",
  "/perkiraan": "Perkiraan permintaan",
  "/rencana-produksi": "Rencana produksi",
  "/persediaan": "Persediaan bahan baku",
  "/produk": "Produk & resep",
  "/produk/tambah": "Tambah produk",
  "/laporan": "Laporan operasional",
  "/pengaturan": "Profil bakery",
  "/produksi": "Konfirmasi produksi",
  "/penjualan": "Penjualan hari ini",
  "/tutup-hari": "Tutup hari",
  "/roti-kering": "Roti kering",
};

function App({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data, error, reload } = useApiData<DashboardData>("/api/dashboard");
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${pageTitles[pathname] ?? (pathname.startsWith("/produk/") ? "Detail produk dan resep" : "Halaman tidak ditemukan")} · PorsiPas`;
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
          <strong>{workspace.bakeryName}</strong>
          <span>{workspace.demo ? "Ruang kerja demo" : "Ruang kerja bakery"}</span>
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
          <NavLink to="/produk"><span className="nav-icon nav-icon--dashboard" aria-hidden="true" />Produk &amp; resep</NavLink>
          <NavLink to="/persediaan"><span className="nav-icon nav-icon--dashboard" aria-hidden="true" />Persediaan</NavLink>
          <NavLink to="/laporan"><span className="nav-icon nav-icon--production" aria-hidden="true" />Laporan</NavLink>
          <NavLink to="/pengaturan"><span className="nav-icon nav-icon--dashboard" aria-hidden="true" />Pengaturan</NavLink>
        </nav>
        {workspace.demo && <p className="demo-mark">Data simulasi</p>}
      </aside>

      <div className="app-main">
        <header className="topbar">
          <span>Operasional bakery</span>
          <div className="topbar__meta">
            {data?.businessDate && <time dateTime={data.businessDate}>{formatDate(data.businessDate)}</time>}
            <Link to="/pengaturan" className="avatar" aria-label="Profil bakery">
              {workspace.bakeryName.split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("")}
            </Link>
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
            <Route path="/persediaan" element={<InventoryPage timezone={workspace.timezone} />} />
            <Route path="/produk" element={<CatalogPage />} />
            <Route path="/produk/tambah" element={<ProductPage onSaved={reload} />} />
            <Route path="/produk/:code" element={<ProductPage onSaved={reload} />} />
            <Route path="/laporan" element={<ReportsPage />} />
            <Route path="/pengaturan" element={<ProfilePage workspace={workspace} onLogout={onLogout}
              onChanged={() => { reload(); onSessionChange(); }} />} />
            <Route path="/produksi" element={<ProductionPage onSaved={reload} />} />
            <Route path="/penjualan" element={<SalesPage onSaved={reload} timezone={workspace.timezone} />} />
            <Route path="/tutup-hari" element={<ClosingPage onNextDay={reload} />} />
            <Route path="*" element={<div className="state-panel"><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke dasbor</Link></div>} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function WorkspaceGate() {
  const { data, error, reload } = useApiData<Workspace | null>("/api/session");
  const navigate = useNavigate();
  const location = useLocation();
  const accessRoute = location.pathname === "/masuk" || location.pathname === "/siapkan";
  useEffect(() => {
    window.addEventListener("porsipas-session-expired", reload);
    return () => window.removeEventListener("porsipas-session-expired", reload);
  }, [reload]);

  if (error || data === undefined) return <PageState error={error} retry={reload} />;
  if (!data) return <AccessPage onSignedIn={(creating) => {
    reload();
    navigate(creating ? "/pengaturan" : accessRoute ? "/" : `${location.pathname}${location.search}`, { replace: true });
  }} />;
  if (accessRoute) return <Navigate to="/" replace />;
  return <App key={data.bakeryId} workspace={data} onSessionChange={reload} onLogout={() => {
    reload();
    navigate("/masuk", { replace: true });
  }} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Elemen utama PorsiPas tidak ditemukan.");

createRoot(root).render(<StrictMode><BrowserRouter><WorkspaceGate /></BrowserRouter></StrictMode>);
