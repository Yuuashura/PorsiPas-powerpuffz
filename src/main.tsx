import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import type { ProductionDashboard } from "../shared/shifts";
import type { Workspace } from "../shared/workspace";
import { PageState } from "./components/page-state";
import { getWorkspacePageTitle, WorkspaceNavigation } from "./components/workspace-navigation";
import { ClosingPage } from "./features/closing/closing-page";
import { CatalogPage } from "./features/catalog/catalog-page";
import { ProductPage } from "./features/catalog/product-page";
import { Dashboard } from "./features/dashboard/dashboard";
import { DryingPage } from "./features/drying/drying-page";
import { InventoryPage } from "./features/inventory/inventory-page";
import { PlanningWorkspace } from "./features/planning-flow/planning-workspace";
import { ProductionPage } from "./features/production/production-page";
import { ReportsPage } from "./features/reports/reports-page";
import { AccessPage } from "./features/workspace/access-page";
import { ProfilePage } from "./features/workspace/profile-page";
import { useApiData } from "./lib/api";
import { formatDate } from "./lib/format";
import "./styles.css";

function WorkspaceApp({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data: dashboard, error, reload: reloadDashboard } = useApiData<ProductionDashboard>("/api/dashboard");
  const { pathname } = useLocation();
  const availableDashboard = error ? undefined : dashboard;
  const dashboardPageState = <PageState error={error} retry={reloadDashboard} />;

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${getWorkspacePageTitle(pathname)} · PorsiPas`;
  }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Lewati ke konten</a>
      <WorkspaceNavigation workspace={workspace} />

      <div className="app-main">
        <header className="topbar">
          <span>Operasional bakery</span>
          <div className="topbar__meta">
            {dashboard?.businessDate && <time dateTime={dashboard.businessDate}>{formatDate(dashboard.businessDate)}</time>}
            <Link to="/pengaturan" className="avatar" aria-label="Profil bakery">
              {workspace.bakeryName.split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("")}
            </Link>
          </div>
        </header>

        <main className="content" id="main-content" tabIndex={-1}>
          <Routes>
            <Route path="/" element={availableDashboard ? <Dashboard data={availableDashboard} /> : dashboardPageState} />
            <Route path="/roti-kering" element={<DryingPage onSaved={reloadDashboard} />} />
            <Route path="/persediaan" element={<InventoryPage timezone={workspace.timezone} />} />
            <Route path="/produk" element={<CatalogPage />} />
            <Route path="/produk/tambah" element={<ProductPage onSaved={reloadDashboard} />} />
            <Route path="/produk/:code" element={<ProductPage onSaved={reloadDashboard} />} />
            <Route path="/laporan" element={<ReportsPage />} />
            <Route path="/pengaturan" element={<ProfilePage workspace={workspace} onLogout={onLogout}
              onChanged={() => { reloadDashboard(); onSessionChange(); }} />} />
            <Route path="/produksi" element={availableDashboard
              ? <ProductionPage data={availableDashboard} reload={reloadDashboard} /> : dashboardPageState} />
            <Route path="/ganti-shift" element={availableDashboard
              ? <ClosingPage key="handover" data={availableDashboard} ending="handover" reload={reloadDashboard} /> : dashboardPageState} />
            <Route path="/tutup-hari" element={availableDashboard
              ? <ClosingPage key="closing" data={availableDashboard} ending="closing" reload={reloadDashboard} /> : dashboardPageState} />
            <Route path="*" element={<div className="state-panel"><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke dasbor</Link></div>} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function WorkspaceGate() {
  const { data: workspace, error, reload: reloadSession } = useApiData<Workspace | null>("/api/session");
  const navigate = useNavigate();
  const location = useLocation();
  const accessRoute = location.pathname === "/masuk" || location.pathname === "/siapkan";
  useEffect(() => {
    window.addEventListener("porsipas-session-expired", reloadSession);
    return () => window.removeEventListener("porsipas-session-expired", reloadSession);
  }, [reloadSession]);

  if (error || workspace === undefined) return <PageState error={error} retry={reloadSession} />;
  if (!workspace) return <AccessPage key={location.key} onSignedIn={() => {
    reloadSession();
    navigate(accessRoute ? "/" : `${location.pathname}${location.search}`, { replace: true });
  }} />;
  if (accessRoute) return <Navigate to="/" replace />;
  const WorkspaceView = workspace.operationMode === "planning" ? PlanningWorkspace : WorkspaceApp;
  return <WorkspaceView key={workspace.bakeryId} workspace={workspace} onSessionChange={reloadSession} onLogout={() => {
    reloadSession();
    navigate("/masuk", { replace: true });
  }} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Elemen utama PorsiPas tidak ditemukan.");

createRoot(root).render(<StrictMode><BrowserRouter><WorkspaceGate /></BrowserRouter></StrictMode>);
