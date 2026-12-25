import { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import type { DashboardData } from "../../../shared/contracts";
import type { Workspace } from "../../../shared/workspace";
import { PageState } from "../../components/page-state";
import { InventoryPage } from "../inventory/inventory-page";
import { ProfilePage } from "../workspace/profile-page";
import { useApiData } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { CatalogPage } from "./catalog/catalog-page";
import { ProductPage } from "./catalog/product-page";
import { ClosingPage } from "./closing/closing-page";
import { Dashboard } from "./dashboard/dashboard";
import { ForecastPage } from "./forecast/forecast-page";
import { MorningPage } from "./operations/morning-page";
import { SalesPage } from "./operations/sales-page";
import { PlanningPage, type PendingPlan } from "./planning/planning-page";
import { ProductionPage } from "./production/production-page";
import { ReportsPage } from "./reports/reports-page";
import { ProcessedStockPage } from "./processed-stock-page";
import "./planning-theme.css";

const menuSections = [
  { label: "Setup toko", links: [
    ["/pengaturan", "Pengaturan & oven"], ["/persediaan", "Persediaan bahan"], ["/produk", "Produk & resep"],
  ] },
  { label: "Operasional harian", links: [
    ["/", "Dasbor hari ini"], ["/stok-pagi", "Periksa stok"], ["/perkiraan", "Perkiraan"],
    ["/rencana-produksi", "Rencana produksi"], ["/produksi", "Produksi"], ["/penjualan", "Penjualan"],
    ["/tutup-hari", "Tutup hari"], ["/roti-kering", "Olahan sisa"],
  ] },
  { label: "Evaluasi", links: [["/laporan", "Laporan harian"]] },
];

function PlanningNavigation({ workspace, dashboard }: { workspace: Workspace; dashboard?: DashboardData }) {
  return (
    <aside className="sidebar planning-sidebar">
      <Link to="/" className="brand" aria-label="PorsiPas, dasbor">
        <span className="brand-mark" aria-hidden="true" />PorsiPas
      </Link>
      <div className="workspace">
        <strong>{workspace.bakeryName}</strong>
        <span>{workspace.demo ? "Data simulasi" : "Ruang kerja bakery"}</span>
      </div>
      <nav className="navigation" aria-label="Menu utama">
        {menuSections.map(({ label, links }) => <div className="menu-section" key={label}>
          <h2>{label}</h2>
          {links.map(([path, name]) => {
            const completed = path === "/stok-pagi" && dashboard?.morningConfirmed;
            return <NavLink key={path} to={path} end={path === "/"}>
              {name}{completed && <span className="menu-complete" aria-label="selesai">✓</span>}
            </NavLink>;
          })}
        </div>)}
      </nav>
    </aside>
  );
}

export function PlanningWorkspace({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data: dashboard, error, reload } = useApiData<DashboardData>("/api/dashboard");
  const [pendingPlan, setPendingPlan] = useState<PendingPlan | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const menuItem = menuSections.flatMap(({ links }) => links).find(([path]) => path === pathname);
    const title = menuItem?.[1] ?? (pathname.startsWith("/produk/") ? "Detail produk" : "PorsiPas");
    document.title = `${title} · PorsiPas`;
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app-shell planning-theme">
      <a className="skip-link" href="#main-content">Lewati ke konten</a>
      <PlanningNavigation workspace={workspace} dashboard={dashboard} />
      <div className="app-main">
        <header className="topbar">
          <span>Operasional bakery</span>
          {dashboard?.businessDate && <time dateTime={dashboard.businessDate}>{formatDate(dashboard.businessDate)}</time>}
        </header>
        <main className="content" id="main-content" tabIndex={-1}>
          <Routes>
            <Route path="/" element={dashboard && !error
              ? <Dashboard data={dashboard} /> : <PageState error={error} retry={reload} />} />
            <Route path="/pengaturan" element={<ProfilePage workspace={workspace} onLogout={onLogout}
              onChanged={() => { reload(); onSessionChange(); }} />} />
            <Route path="/persediaan" element={<InventoryPage timezone={workspace.timezone} planning />} />
            <Route path="/produk" element={<CatalogPage />} />
            <Route path="/produk/tambah" element={<ProductPage onSaved={reload} />} />
            <Route path="/produk/:code" element={<ProductPage onSaved={reload} />} />
            <Route path="/stok-pagi" element={<MorningPage onSaved={reload} />} />
            <Route path="/perkiraan" element={<ForecastPage onSaved={reload} />} />
            <Route path="/rencana-produksi" element={<PlanningPage onSaved={reload} pending={pendingPlan}
              onInventoryVisit={setPendingPlan} clearPending={() => setPendingPlan(null)} />} />
            <Route path="/produksi" element={<ProductionPage onSaved={reload} />} />
            <Route path="/penjualan" element={<SalesPage onSaved={reload} timezone={workspace.timezone} />} />
            <Route path="/tutup-hari" element={<ClosingPage onNextDay={reload} />} />
            <Route path="/roti-kering" element={<ProcessedStockPage onSaved={reload} />} />
            <Route path="/laporan" element={<ReportsPage />} />
            <Route path="*" element={<div className="state-panel"><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke dasbor</Link></div>} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
