import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import type { Workspace } from "../../shared/workspace";
import { GuideLink } from "./guide-link";
import { LogoutButton } from "./logout-button";
import { NotificationButton } from "./notifications";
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

function WorkspaceLinks({ sections, variant, children }: {
  sections: readonly WorkspaceMenuSection[]; variant: "sidebar" | "drawer"; children?: ReactNode;
}) {
  const menu = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const inSidebar = variant === "sidebar";
  const SectionHeading = inSidebar ? "h2" : "h3";

  // The menu is longer than a laptop screen, so the opened page could be scrolled out of it.
  useEffect(() => {
    menu.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  return (
    <nav ref={menu} className="navigation" aria-label={inSidebar ? "Menu samping" : "Menu utama"}>
      {sections.map(({ label, links }) => (
        <div className="menu-section" key={label ?? "main"}>
          {label && <SectionHeading>{label}</SectionHeading>}
          {links.map(({ path, label: name, icon, completed }) => (
            <NavLink key={path} to={path} end={path === "/"}>
              {inSidebar && icon && <span className={`nav-icon nav-icon--${icon}`} aria-hidden="true" />}
              <span>{name}</span>
              {completed && <span className="menu-complete"><span aria-hidden="true">✓</span><span className="sr-only">selesai</span></span>}
            </NavLink>
          ))}
        </div>
      ))}
      {children}
    </nav>
  );
}

function WorkspaceAccount({ workspace, onLogout, onLogoutConfirmed }: {
  workspace: Workspace; onLogout: () => void; onLogoutConfirmed?: () => void;
}) {
  return (
    <footer className="workspace-account">
      <NavLink className="workspace-account__action" to="/pengaturan">
        <WorkspaceAvatar name={workspace.bakeryName} />
        Profil bakery
      </NavLink>
      <LogoutButton className="workspace-account__action workspace-account__logout" onLogout={onLogout}
        onLogoutConfirmed={onLogoutConfirmed} />
    </footer>
  );
}

/** Closes after a page change, and on a screen that is wide enough for the sidebar. */
function useDrawer() {
  const drawer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const { key: locationKey } = useLocation();

  useEffect(() => {
    drawer.current?.close();
  }, [locationKey]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 780px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (!event.matches) drawer.current?.close();
    }
    mobile.addEventListener("change", closeOnDesktop);
    return () => mobile.removeEventListener("change", closeOnDesktop);
  }, []);

  function show() {
    drawer.current?.showModal();
    setOpen(true);
  }

  return { drawer, open, show, markClosed: () => setOpen(false) };
}

/** The menu of a phone, opened from the bar at the top. */
function WorkspaceDrawer({ workspace, sections, onLogout }: {
  workspace: Workspace; sections: readonly WorkspaceMenuSection[]; onLogout: () => void;
}) {
  const { drawer, open, show, markClosed } = useDrawer();
  return (
    <>
      <header className="workspace-menu-bar" aria-label="Bilah menu">
        <WorkspaceBrand />
        <div className="workspace-menu-actions">
          <NotificationButton />
          <button type="button" className="button button--outline workspace-menu-button" aria-haspopup="dialog"
            aria-controls="workspace-menu" aria-expanded={open} onClick={show}>
            <span className="workspace-menu-icon" aria-hidden="true" />
            Menu
          </button>
        </div>
      </header>
      <dialog ref={drawer} id="workspace-menu" className="workspace-menu-drawer" aria-labelledby="workspace-menu-title"
        closedby="any" onClose={markClosed}>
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
        <WorkspaceLinks sections={sections} variant="drawer">
          {/* On a desktop the top bar opens the guide. A phone has no top bar, so the drawer keeps it. */}
          <div className="menu-section"><h3>Bantuan</h3><GuideLink /></div>
        </WorkspaceLinks>
        <WorkspaceAccount workspace={workspace} onLogout={onLogout} onLogoutConfirmed={() => drawer.current?.close()} />
      </dialog>
    </>
  );
}

export function WorkspaceSidebar({ workspace, desktopSections, mobileSections, sidebarOpen, onLogout }: {
  workspace: Workspace;
  desktopSections: readonly WorkspaceMenuSection[];
  mobileSections: readonly WorkspaceMenuSection[];
  sidebarOpen: boolean;
  onLogout: () => void;
}) {
  return (
    <>
      <aside className="sidebar" id="workspace-sidebar" aria-label="Bilah samping" inert={!sidebarOpen}>
        <WorkspaceBrand />
        <div className="workspace">
          <strong>{workspace.bakeryName}</strong>
          <span>Ruang kerja bakery</span>
        </div>
        <WorkspaceLinks sections={desktopSections} variant="sidebar" />
        <WorkspaceAccount workspace={workspace} onLogout={onLogout} />
      </aside>
      <WorkspaceDrawer workspace={workspace} sections={mobileSections} onLogout={onLogout} />
    </>
  );
}
