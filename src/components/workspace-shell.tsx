import { useLayoutEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ActionConfirmationProvider } from "./action-confirmation";
import { RouteSuccess } from "./route-success";

export function WorkspaceShell({ title, theme, renderNavigation, topbarActions, children }: {
  title: string;
  theme?: string;
  renderNavigation: (sidebarOpen: boolean) => ReactNode;
  topbarActions?: ReactNode;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useLayoutEffect(() => {
    document.title = `${title} · PorsiPas`;
    window.scrollTo(0, 0);
  }, [pathname, title]);

  return (
    <div className={theme ? `app-shell ${theme}` : "app-shell"} data-sidebar-open={sidebarOpen}>
      <ActionConfirmationProvider>
        <a className="skip-link" href="#main-content">Lewati ke konten</a>
        {renderNavigation(sidebarOpen)}
        <div className="app-main">
          <header className="topbar">
            <button className="button button--outline desktop-sidebar-button" type="button" aria-controls="workspace-sidebar"
              aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}>
              <span className="desktop-sidebar-icon" aria-hidden="true" />
              {sidebarOpen ? "Sembunyikan menu" : "Tampilkan menu"}
            </button>
            {topbarActions && <div className="topbar__meta">{topbarActions}</div>}
          </header>
          <main className="content" id="main-content" tabIndex={-1}>
            <RouteSuccess />
            <div className="workspace-page" key={pathname}>{children}</div>
          </main>
        </div>
      </ActionConfirmationProvider>
    </div>
  );
}
