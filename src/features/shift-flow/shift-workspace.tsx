import { lazy, Suspense } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import type { ProductionDashboard } from "../../../shared/shifts";
import type { Workspace } from "../../../shared/workspace";
import { OutdatedNotice, PageNotFound, PageState } from "../../components/page-state";
import { WorkspaceAvatar } from "../../components/workspace-avatar";
import { WorkspaceShell } from "../../components/workspace-shell";
import { InventoryPage } from "../inventory/inventory-page";
import { MaterialCreatePage } from "../inventory/material-setup";
import { ProfilePage } from "../workspace/profile-page";
import { useDashboard } from "../workspace/use-dashboard";
import { CatalogPage } from "./catalog/catalog-page";
import { ProductPage } from "./catalog/product-page";
import { ClosingPage } from "./closing/closing-page";
import { Dashboard } from "./dashboard";
import { DryingPage } from "./drying-page";
import { ProductionPage } from "./production-page";
import { ReportsPage } from "./reports-page";
import { getShiftPageTitle, ShiftNavigation } from "./shift-navigation";
import "./shift-flow.css";

// The guide is long, so it is only downloaded by someone who opens it.
const Guide = lazy(async () => {
  const [{ GuidePage }, { shiftGuide }] = await Promise.all([import("../guide/guide-page"), import("./guide/shift-guide")]);
  return { default: () => <GuidePage guide={shiftGuide} /> };
});

export function ShiftWorkspace({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data: dashboard, error, reload: reloadDashboard } = useDashboard<ProductionDashboard>();
  const { pathname } = useLocation();
  const dashboardPageState = <PageState error={error} retry={reloadDashboard} />;

  return (
    <WorkspaceShell title={getShiftPageTitle(pathname)} businessDate={dashboard?.businessDate}
      renderNavigation={(sidebarOpen) => <ShiftNavigation workspace={workspace} sidebarOpen={sidebarOpen} onLogout={onLogout} />}
      topbarActions={<Link to="/pengaturan">
        <WorkspaceAvatar name={workspace.bakeryName} /><span className="sr-only">Profil bakery</span>
      </Link>}>
      {dashboard && <OutdatedNotice error={error} retry={reloadDashboard} />}
      <Routes>
        <Route path="/" element={dashboard ? <Dashboard data={dashboard} /> : dashboardPageState} />
        <Route path="/roti-kering" element={<DryingPage />} />
        <Route path="/persediaan" element={<InventoryPage timezone={workspace.timezone} />} />
        <Route path="/persediaan/tambah" element={<MaterialCreatePage />} />
        <Route path="/produk" element={<CatalogPage />} />
        <Route path="/produk/tambah" element={<ProductPage />} />
        <Route path="/produk/:code" element={<ProductPage />} />
        <Route path="/laporan" element={<ReportsPage />} />
        <Route path="/panduan" element={<Suspense fallback={<PageState error="" retry={reloadDashboard} />}><Guide /></Suspense>} />
        <Route path="/pengaturan" element={<ProfilePage workspace={workspace} onLogout={onLogout}
          onChanged={() => { reloadDashboard(); onSessionChange(); }} />} />
        <Route path="/produksi" element={dashboard
          ? <ProductionPage data={dashboard} reload={reloadDashboard} /> : dashboardPageState} />
        <Route path="/ganti-shift" element={dashboard
          ? <ClosingPage key="handover" data={dashboard} ending="handover" reload={reloadDashboard} /> : dashboardPageState} />
        <Route path="/tutup-hari" element={dashboard
          ? <ClosingPage key="closing" data={dashboard} ending="closing" reload={reloadDashboard} /> : dashboardPageState} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </WorkspaceShell>
  );
}
