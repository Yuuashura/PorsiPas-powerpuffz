import { Link, NavLink } from "react-router-dom";
import type { Workspace } from "../../shared/workspace";

const workspaceNavigation = [
  { path: "/", label: "Dasbor", title: "Produksi hari ini", icon: "dashboard" },
  { path: "/produksi", label: "Produksi", icon: "production" },
  { path: "/ganti-shift", label: "Ganti shift", icon: "closing" },
  { path: "/tutup-hari", label: "Tutup hari", icon: "closing" },
  { path: "/roti-kering", label: "Roti kering", icon: "drying" },
  { path: "/produk", label: "Produk", icon: "dashboard" },
  { path: "/persediaan", label: "Persediaan", title: "Persediaan bahan baku", icon: "dashboard" },
  { path: "/laporan", label: "Laporan", title: "Laporan operasional", icon: "production" },
  { path: "/pengaturan", label: "Pengaturan", title: "Profil bakery", icon: "dashboard" },
];

export function getWorkspacePageTitle(pathname: string) {
  const navigationItem = workspaceNavigation.find(({ path }) => path === pathname);
  if (navigationItem) return navigationItem.title ?? navigationItem.label;
  if (pathname === "/produk/tambah") return "Tambah produk";
  if (pathname.startsWith("/produk/")) return "Detail produk";
  return "Halaman tidak ditemukan";
}

export function WorkspaceNavigation({ workspace }: { workspace: Workspace }) {
  return (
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
        {workspaceNavigation.map(({ path, label, icon }) => (
          <NavLink key={path} to={path} end={path === "/"}>
            <span className={`nav-icon nav-icon--${icon}`} aria-hidden="true" />{label}
          </NavLink>
        ))}
      </nav>
      {workspace.demo && <p className="demo-mark">Data simulasi</p>}
    </aside>
  );
}
