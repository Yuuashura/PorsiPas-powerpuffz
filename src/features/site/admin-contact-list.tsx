import type { SiteSettings } from "../../../shared/site";
import type { ApiData } from "../../lib/api";
import { adminContacts } from "./admin-contacts";
import "./admin-contacts.css";

/** The home page and the closed registration show the same ways to reach the admin. */
export function AdminContactList({ site: { data: site, error } }: { site: Pick<ApiData<SiteSettings>, "data" | "error"> }) {
  if (error) return <p>Kontak admin belum bisa dimuat. Coba lagi sebentar lagi.</p>;
  if (!site) return <p>Memuat kontak…</p>;
  const contacts = adminContacts(site);
  if (contacts.length === 0) return <p>Kontak admin belum diisi.</p>;
  return (
    <ul className="admin-contacts">
      {contacts.map(({ label, value, href }) => <li key={label}><span>{label}</span><a href={href}>{value}</a></li>)}
      {site.hours && <li><span>Jam layanan</span><span>{site.hours}</span></li>}
    </ul>
  );
}
