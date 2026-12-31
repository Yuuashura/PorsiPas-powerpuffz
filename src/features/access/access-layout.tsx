import { useLayoutEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ToastViewport } from "../../components/action-toast";
import { BrandMark } from "../../components/brand-mark";
import { BreadShop } from "../../components/bread-shop";
import "./access.css";

export function AccessLayout({ title, intro, help, children }: {
  title: string; intro: ReactNode; help: ReactNode; children: ReactNode;
}) {
  useLayoutEffect(() => {
    document.title = `${title} · PorsiPas`;
    window.scrollTo(0, 0);
  }, [title]);
  return (
    <main className="access-layout planning-theme">
      <div className="access-main">
        <Link className="brand" to="/" aria-label="PorsiPas, beranda"><BrandMark />PorsiPas</Link>
        <div className="access-form">
          <h1>{title}</h1>
          <p className="muted">{intro}</p>
          {children}
          <div className="access-help">{help}</div>
        </div>
      </div>
      <aside className="access-photo">
        <BreadShop />
        <h2>Rencana produksi untuk dapur UMKM</h2>
        <p>Perkirakan permintaan, siapkan bahan, dan manfaatkan sisa roti.</p>
      </aside>
      <ToastViewport />
    </main>
  );
}
