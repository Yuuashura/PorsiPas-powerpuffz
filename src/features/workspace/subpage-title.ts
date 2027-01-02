/** Titles for pages that both workspaces open from another page instead of from the menu. */
export function subpageTitle(pathname: string) {
  if (pathname === "/persediaan/tambah") return "Tambah bahan baku";
  if (pathname === "/produk/tambah") return "Tambah produk";
  if (pathname === "/panduan") return "Panduan";
  if (pathname.startsWith("/produk/")) return "Detail produk";
  return "Halaman tidak ditemukan";
}
