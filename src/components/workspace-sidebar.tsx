import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import type { Workspace } from "../../shared/workspace";
import { LogoutButton } from "./logout-button";
import { WorkspaceAvatar } from "./workspace-avatar";
import { BrandMark } from "./brand-mark";

type WorkspaceMenuItem = { path: string; label: string; icon?: string; completed?: boolean };

export type WorkspaceMenuSection = { label?: string; links: readonly WorkspaceMenuItem[] };

function WorkspaceBrand() {
  return (
    <Link to="/" className="brand" aria-label="PorsiPas, dasbor">
      <BrandMark />
      PorsiPas
    </Link>
  );
}

function WorkspaceLinks({ sections, variant }: { sections: readonly WorkspaceMenuSection[]; variant: "sidebar" | "drawer" }) {
  const inSidebar = variant === "sidebar";
  const SectionHeading = inSidebar ? "h2" : "h3";
  return (
    <nav className="navigation" aria-label="Menu utama">
      {sections.map(({ label, links }) => (
        <div className="menu-section" key={label ?? "main"}>
          {label && <SectionHeading>{label}</SectionHeading>}
          {links.map(({ path, label: name, icon, completed }) => (
            <NavLink key={path} to={path} end={path === "/"}>
              {inSidebar && icon && <span className={`nav-icon nav-icon--${icon}`} aria-hidden="true" />}
              <span>{name}</span>
              {completed && <span className="menu-complete" aria-label="selesai">✓</span>}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

function WorkspaceAccount({ workspace, onLogout, onLogoutConfirmed }: {
  workspace: Workspace; onLogout: () => void; onLogoutConfirmed?: () => void;
}) {
  return (
    <footer className="workspace-account">
      <NavLink className="workspace-account__action" to="/pengaturan" aria-label="Profil bakery">
        <WorkspaceAvatar name={workspace.bakeryName} />
        Profil bakery
      </NavLink>
      <LogoutButton className="workspace-account__action workspace-account__logout" onLogout={onLogout}
        onLogoutConfirmed={onLogoutConfirmed} />
    </footer>
  );
}

export function WorkspaceSidebar({ workspace, desktopSections, mobileSections, sidebarOpen, onLogout }: {
  workspace: Workspace;
  desktopSections: readonly WorkspaceMenuSection[];
  mobileSections: readonly WorkspaceMenuSection[];
  sidebarOpen: boolean;
  onLogout: () => void;
}) {
  const menu = useRef<HTMLDialogElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { key: locationKey } = useLocation();

  useEffect(() => {
    menu.current?.close();
  }, [locationKey]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 780px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (!event.matches) menu.current?.close();
    }
    mobile.addEventListener("change", closeOnDesktop);
    return () => mobile.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <>
      <aside className="sidebar" id="workspace-sidebar" inert={!sidebarOpen}>
        <WorkspaceBrand />
        <div className="workspace">
          <strong>{workspace.bakeryName}</strong>
          <span>Ruang kerja bakery</span>
        </div>
        <WorkspaceLinks sections={desktopSections} variant="sidebar" />
        <WorkspaceAccount workspace={workspace} onLogout={onLogout} />
      </aside>
      <header className="workspace-menu-bar">
        <WorkspaceBrand />
        <button type="button" className="button button--outline workspace-menu-button" aria-haspopup="dialog"
          aria-controls="workspace-menu" aria-expanded={menuOpen} onClick={() => {
            menu.current?.showModal();
            setMenuOpen(true);
          }}>
          <span className="workspace-menu-icon" aria-hidden="true" />
          Menu
        </button>
      </header>
      <dialog ref={menu} id="workspace-menu" className="workspace-menu-drawer" aria-labelledby="workspace-menu-title"
        closedby="any" onClose={() => setMenuOpen(false)}>
        <div className="workspace-menu-heading">
          <div>
            <h2 id="workspace-menu-title">{workspace.bakeryName}</h2>
            <p>Ruang kerja bakery</p>
          </div>
          <form method="dialog">
            <button className="button button--outline workspace-menu-button" type="submit" aria-label="Tutup menu">
              Tutup
            </button>
          </form>
        </div>
        <WorkspaceLinks sections={mobileSections} variant="drawer" />
        <WorkspaceAccount workspace={workspace} onLogout={onLogout} onLogoutConfirmed={() => menu.current?.close()} />
      </dialog>
    </>
  );
}
