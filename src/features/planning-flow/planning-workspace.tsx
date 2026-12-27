import { useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import type { DashboardData } from "../../../shared/contracts";
import type { Workspace } from "../../../shared/workspace";
import { PageState } from "../../components/page-state";
import { getWorkspacePageTitle } from "../../components/workspace-navigation";
import { WorkspaceSidebar } from "../../components/workspace-sidebar";
import { WorkspaceShell } from "../../components/workspace-shell";
import { GuidePage } from "../guide/guide-page";
import { InventoryPage } from "../inventory/inventory-page";
import { MaterialCreatePage } from "../inventory/material-setup";
import { ProfilePage } from "../workspace/profile-page";
import { useApiData } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { CatalogPage } from "./catalog/catalog-page";
import { ProductPage } from "./catalog/product-page";
import { ClosingPage } from "./closing/closing-page";
import { DailyStepPosition } from "./daily-flow-guide";
import { dailySteps } from "./daily-steps";
import { Dashboard } from "./dashboard/dashboard";
import { ForecastPage } from "./forecast/forecast-page";
import { MorningPage } from "./operations/morning-page";
import { SalesPage } from "./operations/sales-page";
import type { PendingPlan } from "./planning/plan-draft";
import { PlanningPage } from "./planning/planning-page";
import { ProductionPage } from "./production/production-page";
import { ReportsPage } from "./reports/reports-page";
import { ProcessedStockPage } from "./processed-stock-page";
import "./planning-theme.css";

const menuSections = [
  { label: "Setup toko", links: [
    ["/pengaturan", "Pengaturan & oven"], ["/persediaan", "Persediaan bahan"], ["/produk", "Produk & resep"],
  ] },
  { label: "Operasional harian", links: [
    ["/", "Dasbor hari ini"], ...dailySteps.map(({ path, label }) => [path, label]), ["/roti-kering", "Olahan sisa"],
  ] },
  { label: "Evaluasi", links: [["/laporan", "Laporan harian"]] },
  { label: "Bantuan", links: [["/panduan", "Panduan"]] },
];

function PlanningNavigation({ workspace, dashboard, sidebarOpen, onLogout }: {
  workspace: Workspace; dashboard?: DashboardData; sidebarOpen: boolean; onLogout: () => void;
}) {
  const [setup, operations, evaluation, help] = menuSections.map(({ label, links }) => ({
    label,
    links: links.map(([path, name]) => ({ path, label: name, completed: path === "/stok-pagi" && dashboard?.morningConfirmed })),
  }));

  return (
    <WorkspaceSidebar workspace={workspace} sidebarOpen={sidebarOpen} desktopSections={[setup, operations, evaluation, help]}
      mobileSections={[operations, setup, evaluation, help]} onLogout={onLogout} />
  );
}

export function PlanningWorkspace({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data: dashboard, error, reload } = useApiData<DashboardData>("/api/dashboard");
  const [pendingPlan, setPendingPlan] = useState<PendingPlan | null>(null);
  const { pathname } = useLocation();

  const menuItem = menuSections.flatMap(({ links }) => links).find(([path]) => path === pathname);
  const title = menuItem?.[1] ?? getWorkspacePageTitle(pathname);

  return (
    <WorkspaceShell title={title} theme="planning-theme"
      renderNavigation={(sidebarOpen) => <PlanningNavigation workspace={workspace} dashboard={dashboard}
        sidebarOpen={sidebarOpen} onLogout={onLogout} />}
      topbarActions={dashboard?.businessDate && <time dateTime={dashboard.businessDate}>{formatDate(dashboard.businessDate)}</time>}>
      <DailyStepPosition pathname={pathname} />
      <Routes>
        <Route path="/" element={dashboard && !error
          ? <Dashboard data={dashboard} /> : <PageState error={error} retry={reload} />} />
        <Route path="/pengaturan" element={<ProfilePage workspace={workspace} onLogout={onLogout}
          onChanged={() => { reload(); onSessionChange(); }} />} />
        <Route path="/persediaan" element={<InventoryPage timezone={workspace.timezone} planning />} />
        <Route path="/persediaan/tambah" element={<MaterialCreatePage onSaved={reload} planning />} />
        <Route path="/produk" element={<CatalogPage />} />
        <Route path="/produk/tambah" element={<ProductPage onSaved={reload} />} />
        <Route path="/produk/:code" element={<ProductPage onSaved={reload} />} />
        <Route path="/stok-pagi" element={<MorningPage onSaved={reload} />} />
        <Route path="/perkiraan" element={<ForecastPage onSaved={reload} />} />
        <Route path="/rencana-produksi" element={<PlanningPage onSaved={reload} pending={pendingPlan}
          onInventoryVisit={setPendingPlan} clearPending={() => setPendingPlan(null)} />} />
        <Route path="/produksi" element={<ProductionPage onSaved={reload} />} />
        <Route path="/penjualan" element={<SalesPage onSaved={reload} timezone={workspace.timezone} />} />
        <Route path="/tutup-hari" element={<ClosingPage onSaved={reload} />} />
        <Route path="/roti-kering" element={<ProcessedStockPage onSaved={reload} />} />
        <Route path="/laporan" element={<ReportsPage />} />
        <Route path="/panduan" element={<GuidePage mode={workspace.operationMode} />} />
        <Route path="*" element={<div className="state-panel"><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke dasbor</Link></div>} />
      </Routes>
    </WorkspaceShell>
  );
}
