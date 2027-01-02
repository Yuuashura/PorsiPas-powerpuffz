import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { BrandMark } from "../../components/brand-mark";
import { BreadDoodle, type BreadName } from "../../components/bread-doodles";
import { BreadShop } from "../../components/bread-shop";
import { DoughText } from "../../components/dough-text";
import type { SiteSettings } from "../../../shared/site";
import { useApiData, type ApiData } from "../../lib/api";
import { dailySteps } from "../../lib/daily-steps";
import { AdminContactList } from "../site/admin-contact-list";
import { productionExample } from "./production-example";
import { useSeen } from "./use-seen";
import "./home.css";
import "./home-doodles.css";

const sections = [
  { id: "beranda", label: "Beranda" },
  { id: "contoh", label: "Contoh" },
  { id: "alur", label: "Alur" },
  { id: "tentang", label: "Tentang" },
  { id: "kontak", label: "Kontak" },
];

function HomeHeader() {
  return (
    <header className="home-header">
      <Link className="brand" to="/"><BrandMark />PorsiPas</Link>
      <nav aria-label="Menu beranda">
        {sections.map(({ id, label }) => <a href={`#${id}`} key={id}><DoughText>{label}</DoughText></a>)}
      </nav>
      <div className="home-header__access">
        <Link className="button button--outline" to="/masuk">Masuk</Link>
        <Link className="button button--primary" to="/daftar">Daftar</Link>
      </div>
    </header>
  );
}

/** Drawings behind the text of a section. The styles decide where each one stands. */
function HomeDoodles({ breads }: { breads: BreadName[] }) {
  return <div className="home-doodles">{breads.map((bread, order) => <BreadDoodle key={bread} bread={bread} order={order} />)}</div>;
}

function HeroBanner() {
  return (
    <section className="home-hero" id="beranda">
      <HomeDoodles breads={["croissant", "wheat", "bagel", "bun", "slice", "baguette"]} />
      <div className="home-hero__text">
        <strong className="home-tagline" lang="en">Bake smarter. Waste less.</strong>
        <h1>Berapa roti yang perlu dibuat hari ini?</h1>
        <p>PorsiPas membantu pemilik bakery menghitungnya dari catatan penjualan, stok pagi, kapasitas oven, dan bahan yang ada.
          Tujuannya menekan food waste tanpa membuat pembeli kehabisan.</p>
        <div className="home-actions">
          <Link className="button button--primary" to="/daftar">Daftarkan bakery</Link>
          <a className="button button--outline" href="#contoh">Lihat contoh hitungan</a>
        </div>
      </div>
      <BreadShop />
    </section>
  );
}

function ProductionExample() {
  const { soldPerDay, forecastUnits, availableUnits, neededUnits, unitsPerTray, choices } = productionExample;
  const section = useSeen<HTMLElement>();
  return (
    <section className="home-example home-reveal" id="contoh" ref={section}>
      <HomeDoodles breads={["baguette", "wheat"]} />
      <div>
        <h2>Contoh hitungan Roti Cokelat</h2>
        <p>Angka penjualan dan stok ini contoh. Hasilnya dihitung dengan rumus yang sama seperti di aplikasi.</p>
      </div>
      <dl>
        <div><dt>Terjual selama tujuh hari terakhir</dt><dd>{soldPerDay.join(", ")}</dd></div>
        <div><dt>Perkiraan permintaan, hari terbaru berbobot lebih besar</dt><dd>{forecastUnits} roti</dd></div>
        <div><dt>Stok pagi yang masih layak dijual</dt><dd>{availableUnits} roti</dd></div>
        <div className="home-example__result"><dt>Perlu dibuat</dt><dd>{neededUnits} roti</dd></div>
        {choices.map(({ trays, produced, shortage, surplus }) => (
          <div key={trays}>
            <dt>Pilihan {trays} loyang, isi {unitsPerTray} roti per loyang</dt>
            <dd>{produced} roti, {shortage > 0 ? `kurang ${shortage}` : `lebih ${surplus}`}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function DailyFlow() {
  const section = useSeen<HTMLElement>();
  return (
    <section className="home-flow home-reveal" id="alur" ref={section}>
      <HomeDoodles breads={["croissant"]} />
      <h2>Satu hari di PorsiPas</h2>
      <ol>
        {dailySteps.map(({ path, label, detail }) => <li key={path}><strong>{label}</strong><span>{detail}</span></li>)}
      </ol>
      <p>Stok bahan berkurang saat hasil produksi dikonfirmasi. Roti yang tersisa bisa disimpan, diolah, dialihkan, atau dibuang,
        lalu semuanya tercatat di Laporan &amp; Waste Analysis.</p>
    </section>
  );
}

function AboutAndContact({ site }: { site: ApiData<SiteSettings> }) {
  const section = useSeen<HTMLDivElement>();
  return (
    <div className="home-about home-reveal" ref={section}>
      <HomeDoodles breads={["wheat"]} />
      <section id="tentang">
        <h2>Tentang PorsiPas</h2>
        <p>PorsiPas dibuat untuk pemilik dan pengelola UMKM bakery yang memanggang rotinya sendiri. Setiap bakery punya ruang kerja
          dan data terpisah.</p>
        <p>Aplikasi ini tidak menggantikan kasir. Perkiraannya adalah taksiran, lalu kamu memilih atau mengisi sendiri jumlah loyangnya.</p>
      </section>
      <section id="kontak">
        <h2>Kontak admin</h2>
        <p>Hubungi admin jika akunmu dinonaktifkan atau kode verifikasi tidak sampai. {site.data?.registrationOpen === false
          ? "Pendaftaran sedang ditutup, jadi akun baru dibuat lewat admin."
          : <>Untuk membuat akun, cukup <Link to="/daftar">daftarkan bakery</Link> dengan emailmu.</>}</p>
        <AdminContactList site={site} />
      </section>
    </div>
  );
}

/** The page explains the product, so it stays readable while the session or database is unavailable. */
export function HomePage({ notice }: { notice?: ReactNode }) {
  const { hash } = useLocation();
  const site = useApiData<SiteSettings>("/api/site");
  useEffect(() => { document.title = "PorsiPas · Perencanaan produksi bakery"; }, []);
  // The browser looks for the hash target before the session check has rendered this page.
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);

  return (
    <div className="home planning-theme">
      <a className="skip-link" href="#main-content">Lewati ke konten</a>
      <HomeHeader />
      {notice && <div className="home-notice">{notice}</div>}
      {site.data?.notice && <p className="home-notice home-notice--admin"><strong>Pemberitahuan.</strong> {site.data.notice}</p>}
      <main id="main-content" tabIndex={-1}>
        <HeroBanner />
        <ProductionExample />
        <DailyFlow />
        <AboutAndContact site={site} />
      </main>
      <footer className="home-footer">PorsiPas dibuat oleh tim POWERPUFFZ.</footer>
    </div>
  );
}
