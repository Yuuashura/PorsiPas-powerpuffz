import { Link, Route, Routes, useLocation } from "react-router-dom";
import type { ProductionDashboard } from "../../../shared/shifts";
import type { Workspace } from "../../../shared/workspace";
import { PageNotFound, PageState } from "../../components/page-state";
import { WorkspaceAvatar } from "../../components/workspace-avatar";
import { WorkspaceShell } from "../../components/workspace-shell";
import { useApiData } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { GuidePage } from "../guide/guide-page";
import { InventoryPage } from "../inventory/inventory-page";
import { MaterialCreatePage } from "../inventory/material-setup";
import { ProfilePage } from "../workspace/profile-page";
import { CatalogPage } from "./catalog/catalog-page";
import { ProductPage } from "./catalog/product-page";
import { ClosingPage } from "./closing/closing-page";
import { Dashboard } from "./dashboard";
import { DryingPage } from "./drying-page";
import { ProductionPage } from "./production-page";
import { ReportsPage } from "./reports-page";
import { getShiftPageTitle, ShiftNavigation } from "./shift-navigation";
import "./shift-flow.css";

export function ShiftWorkspace({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data: dashboard, error, reload: reloadDashboard } = useApiData<ProductionDashboard>("/api/dashboard");
  const { pathname } = useLocation();
  const availableDashboard = error ? undefined : dashboard;
  const dashboardPageState = <PageState error={error} retry={reloadDashboard} />;

  return (
    <WorkspaceShell title={getShiftPageTitle(pathname)}
      renderNavigation={(sidebarOpen) => <ShiftNavigation workspace={workspace} sidebarOpen={sidebarOpen} onLogout={onLogout} />}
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
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </WorkspaceShell>
  );
}
