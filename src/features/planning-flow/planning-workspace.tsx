import { lazy, Suspense, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import type { DashboardData } from "../../../shared/contracts";
import type { Workspace } from "../../../shared/workspace";
import { PageNotFound, PageState } from "../../components/page-state";
import { WorkspaceSidebar } from "../../components/workspace-sidebar";
import { WorkspaceShell } from "../../components/workspace-shell";
import { InventoryPage } from "../inventory/inventory-page";
import { MaterialCreatePage } from "../inventory/material-setup";
import { ProfilePage } from "../workspace/profile-page";
import { subpageTitle } from "../workspace/subpage-title";
import { useDashboard } from "../workspace/use-dashboard";
import { CatalogPage } from "./catalog/catalog-page";
import { ProductPage } from "./catalog/product-page";
import { ClosingPage } from "./closing/closing-page";
import { DailyStepPosition } from "./daily-flow-guide";
import { dailySteps } from "../../lib/daily-steps";
import { Dashboard } from "./dashboard/dashboard";
import { ForecastPage } from "./forecast/forecast-page";
import { MorningPage } from "./operations/morning-page";
import { SalesPage } from "./operations/sales-page";
import type { PlanChoices } from "./planning/plan-draft";
import { PlanningPage } from "./planning/planning-page";
import { ProductionPage } from "./production/production-page";
import { ReportsPage } from "./reports/reports-page";
import { ProcessedStockPage } from "./processed-stock-page";
import "./planning-flow.css";

// The guide is long, so it is only downloaded by someone who opens it.
const Guide = lazy(async () => {
  const [{ GuidePage }, { planningGuide }] = await Promise.all([import("../guide/guide-page"), import("./guide/planning-guide")]);
  return { default: () => <GuidePage guide={planningGuide} /> };
});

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

  // On a desktop the top bar opens the guide. A phone has no top bar, so the drawer keeps it.
  return (
    <WorkspaceSidebar workspace={workspace} sidebarOpen={sidebarOpen} desktopSections={[setup, operations, evaluation]}
      mobileSections={[operations, setup, evaluation, help]} onLogout={onLogout} />
  );
}

export function PlanningWorkspace({ workspace, onSessionChange, onLogout }: {
  workspace: Workspace; onSessionChange: () => void; onLogout: () => void;
}) {
  const { data: dashboard, error, reload } = useDashboard<DashboardData>();
  const [pendingPlan, setPendingPlan] = useState<PlanChoices | null>(null);
  const { pathname } = useLocation();

  const menuItem = menuSections.flatMap(({ links }) => links).find(([path]) => path === pathname);
  const title = menuItem?.[1] ?? subpageTitle(pathname);

  return (
    <WorkspaceShell title={title} theme="planning-theme" businessDate={dashboard?.businessDate}
      renderNavigation={(sidebarOpen) => <PlanningNavigation workspace={workspace} dashboard={dashboard}
        sidebarOpen={sidebarOpen} onLogout={onLogout} />}>
      <DailyStepPosition pathname={pathname} />
      <Routes>
        <Route path="/" element={dashboard && !error
          ? <Dashboard data={dashboard} /> : <PageState error={error} retry={reload} />} />
        <Route path="/pengaturan" element={<ProfilePage workspace={workspace} onLogout={onLogout}
          onChanged={() => { reload(); onSessionChange(); }} />} />
        <Route path="/persediaan" element={<InventoryPage timezone={workspace.timezone} planning />} />
        <Route path="/persediaan/tambah" element={<MaterialCreatePage planning />} />
        <Route path="/produk" element={<CatalogPage />} />
        <Route path="/produk/tambah" element={<ProductPage />} />
        <Route path="/produk/:code" element={<ProductPage />} />
        <Route path="/stok-pagi" element={<MorningPage />} />
        <Route path="/perkiraan" element={<ForecastPage />} />
        <Route path="/rencana-produksi" element={<PlanningPage pending={pendingPlan}
          onInventoryVisit={setPendingPlan} clearPending={() => setPendingPlan(null)} />} />
        <Route path="/produksi" element={<ProductionPage />} />
        <Route path="/penjualan" element={<SalesPage timezone={workspace.timezone} />} />
        <Route path="/tutup-hari" element={<ClosingPage />} />
        <Route path="/roti-kering" element={<ProcessedStockPage />} />
        <Route path="/laporan" element={<ReportsPage />} />
        <Route path="/panduan" element={<Suspense fallback={<PageState error="" retry={reload} />}><Guide /></Suspense>} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </WorkspaceShell>
  );
}
