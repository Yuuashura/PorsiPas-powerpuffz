import type { Workspace } from "../../../shared/workspace";
import { WorkspaceSidebar, type WorkspaceMenuSection } from "../../components/workspace-sidebar";
import { subpageTitle } from "../workspace/subpage-title";

const shiftMenu = [
  { path: "/", label: "Dasbor", title: "Produksi hari ini", icon: "dashboard", section: "Operasional harian" },
  { path: "/produksi", label: "Produksi", icon: "production", section: "Operasional harian" },
  { path: "/ganti-shift", label: "Ganti shift", icon: "closing", section: "Operasional harian" },
  { path: "/tutup-hari", label: "Tutup hari", icon: "closing", section: "Operasional harian" },
  { path: "/roti-kering", label: "Roti kering", icon: "drying", section: "Operasional harian" },
  { path: "/produk", label: "Produk", icon: "dashboard", section: "Setup toko" },
  { path: "/persediaan", label: "Persediaan", title: "Persediaan bahan baku", icon: "dashboard", section: "Setup toko" },
  { path: "/laporan", label: "Laporan", title: "Laporan operasional", icon: "production", section: "Evaluasi" },
  { path: "/pengaturan", label: "Pengaturan", title: "Profil bakery", icon: "dashboard", section: "Setup toko" },
  { path: "/panduan", label: "Panduan", section: "Bantuan" },
];

// On a desktop the top bar opens the guide. A phone has no top bar, so the drawer keeps it.
const desktopSections: WorkspaceMenuSection[] = [{ links: shiftMenu.filter(({ section }) => section !== "Bantuan") }];
const mobileSections: WorkspaceMenuSection[] = ["Operasional harian", "Setup toko", "Evaluasi", "Bantuan"].map((label) => ({
  label,
  links: shiftMenu.filter(({ section }) => section === label),
}));

export function getShiftPageTitle(pathname: string) {
  const menuItem = shiftMenu.find(({ path }) => path === pathname);
  return menuItem ? menuItem.title ?? menuItem.label : subpageTitle(pathname);
}

export function ShiftNavigation({ workspace, sidebarOpen, onLogout }: {
  workspace: Workspace; sidebarOpen: boolean; onLogout: () => void;
}) {
  return <WorkspaceSidebar workspace={workspace} desktopSections={desktopSections} mobileSections={mobileSections}
    sidebarOpen={sidebarOpen} onLogout={onLogout} />;
}
