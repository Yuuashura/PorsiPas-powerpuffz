import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { ActionConfirmationProvider } from "../../components/action-confirmation";
import { ToastViewport } from "../../components/action-toast";
import { BrandMark } from "../../components/brand-mark";
import { LogoutButton } from "../../components/logout-button";
import { AccountsPage } from "./accounts-page";
import { WebsitePage } from "./website-page";
import "./superadmin.css";

const websitePath = "/pengaturan-website";

export function SuperadminPage({ email, onLogout }: { email: string; onLogout: () => void }) {
  return (
    <div className="planning-theme superadmin-layout">
      <ActionConfirmationProvider>
        <a className="skip-link" href="#main-content">Lewati ke konten</a>
        <header className="superadmin-bar">
          <span className="brand"><BrandMark />PorsiPas</span>
          <nav aria-label="Menu admin">
            <NavLink to="/" end>Akun bakery</NavLink>
            <NavLink to={websitePath}>Pengaturan website</NavLink>
          </nav>
          <span className="superadmin-bar__email">{email}</span>
          <LogoutButton onLogout={onLogout} />
        </header>
        <main className="content workspace-page" id="main-content" tabIndex={-1}>
          <Routes>
            <Route path="/" element={<AccountsPage />} />
            <Route path={websitePath} element={<WebsitePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </ActionConfirmationProvider>
      <ToastViewport />
    </div>
  );
}
