import type { Workspace } from "../../shared/workspace";
import { WorkspaceSidebar, type WorkspaceMenuSection } from "./workspace-sidebar";

const workspaceNavigation = [
  { path: "/", label: "Dasbor", title: "Produksi hari ini", icon: "dashboard", section: "Operasional harian" },
  { path: "/produksi", label: "Produksi", icon: "production", section: "Operasional harian" },
  { path: "/ganti-shift", label: "Ganti shift", icon: "closing", section: "Operasional harian" },
  { path: "/tutup-hari", label: "Tutup hari", icon: "closing", section: "Operasional harian" },
  { path: "/roti-kering", label: "Roti kering", icon: "drying", section: "Operasional harian" },
  { path: "/produk", label: "Produk", icon: "dashboard", section: "Setup toko" },
  { path: "/persediaan", label: "Persediaan", title: "Persediaan bahan baku", icon: "dashboard", section: "Setup toko" },
  { path: "/laporan", label: "Laporan", title: "Laporan operasional", icon: "production", section: "Evaluasi" },
  { path: "/pengaturan", label: "Pengaturan", title: "Profil bakery", icon: "dashboard", section: "Setup toko" },
  { path: "/panduan", label: "Panduan", icon: "guide", section: "Bantuan" },
];

const desktopSections: WorkspaceMenuSection[] = [{ links: workspaceNavigation }];
const mobileSections: WorkspaceMenuSection[] = ["Operasional harian", "Setup toko", "Evaluasi", "Bantuan"].map((label) => ({
  label,
  links: workspaceNavigation.filter(({ section }) => section === label),
}));

export function getWorkspacePageTitle(pathname: string) {
  const navigationItem = workspaceNavigation.find(({ path }) => path === pathname);
  if (navigationItem) return navigationItem.title ?? navigationItem.label;
  if (pathname === "/persediaan/tambah") return "Tambah bahan baku";
  if (pathname === "/produk/tambah") return "Tambah produk";
  if (pathname.startsWith("/produk/")) return "Detail produk";
  return "Halaman tidak ditemukan";
}

export function WorkspaceNavigation({ workspace, sidebarOpen, onLogout }: {
  workspace: Workspace; sidebarOpen: boolean; onLogout: () => void;
}) {
  return <WorkspaceSidebar workspace={workspace} desktopSections={desktopSections} mobileSections={mobileSections}
    sidebarOpen={sidebarOpen} onLogout={onLogout} />;
}
