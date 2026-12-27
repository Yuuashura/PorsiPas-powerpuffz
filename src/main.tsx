import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import type { ProductionDashboard } from "../shared/shifts";
import type { Workspace } from "../shared/workspace";
import { ToastProvider, useToast } from "./components/action-toast";
import { PageState } from "./components/page-state";
import { getWorkspacePageTitle, WorkspaceNavigation } from "./components/workspace-navigation";
import { WorkspaceShell } from "./components/workspace-shell";
import { WorkspaceAvatar } from "./components/workspace-avatar";
import { ClosingPage } from "./features/closing/closing-page";
import { CatalogPage } from "./features/catalog/catalog-page";
import { ProductPage } from "./features/catalog/product-page";
import { Dashboard } from "./features/dashboard/dashboard";
import { DryingPage } from "./features/drying/drying-page";
import { GuidePage } from "./features/guide/guide-page";
import { InventoryPage } from "./features/inventory/inventory-page";
import { MaterialCreatePage } from "./features/inventory/material-setup";
import { PlanningWorkspace } from "./features/planning-flow/planning-workspace";
import { ProductionPage } from "./features/production/production-page";
import { ReportsPage } from "./features/reports/reports-page";
import { AccessPage } from "./features/workspace/access-page";
import { ProfilePage } from "./features/workspace/profile-page";
import { useApiData } from "./lib/api";
import { formatDate } from "./lib/format";
import "./styles.css";
import "./motion.css";

function WorkspaceApp({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data: dashboard, error, reload: reloadDashboard } = useApiData<ProductionDashboard>("/api/dashboard");
  const { pathname } = useLocation();
  const availableDashboard = error ? undefined : dashboard;
  const dashboardPageState = <PageState error={error} retry={reloadDashboard} />;

  return (
    <WorkspaceShell title={getWorkspacePageTitle(pathname)}
      renderNavigation={(sidebarOpen) => <WorkspaceNavigation workspace={workspace} sidebarOpen={sidebarOpen} onLogout={onLogout} />}
      topbarActions={<>
        {dashboard?.businessDate && <time dateTime={dashboard.businessDate}>{formatDate(dashboard.businessDate)}</time>}
        <Link to="/pengaturan" aria-label="Profil bakery"><WorkspaceAvatar name={workspace.bakeryName} /></Link>
      </>}>
      <Routes>
        <Route path="/" element={availableDashboard ? <Dashboard data={availableDashboard} /> : dashboardPageState} />
        <Route path="/roti-kering" element={<DryingPage onSaved={reloadDashboard} />} />
        <Route path="/persediaan" element={<InventoryPage timezone={workspace.timezone} />} />
        <Route path="/persediaan/tambah" element={<MaterialCreatePage onSaved={reloadDashboard} />} />
        <Route path="/produk" element={<CatalogPage />} />
        <Route path="/produk/tambah" element={<ProductPage onSaved={reloadDashboard} />} />
        <Route path="/produk/:code" element={<ProductPage onSaved={reloadDashboard} />} />
        <Route path="/laporan" element={<ReportsPage />} />
        <Route path="/panduan" element={<GuidePage mode={workspace.operationMode} />} />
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
    </WorkspaceShell>
  );
}

function WorkspaceGate() {
  const { data: workspace, error, reload: reloadSession, setData: setWorkspace } = useApiData<Workspace | null>("/api/session");
  const navigate = useNavigate();
  const location = useLocation();
  const showToast = useToast();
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
    setWorkspace(null);
    reloadSession();
    showToast("success", "Kamu sudah keluar dari PorsiPas.");
    navigate("/masuk", { replace: true });
  }} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Elemen utama PorsiPas tidak ditemukan.");

createRoot(root).render(<StrictMode><BrowserRouter><ToastProvider><WorkspaceGate /></ToastProvider></BrowserRouter></StrictMode>);
