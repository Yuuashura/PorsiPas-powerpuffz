import { useLayoutEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { formatDate } from "../lib/format";
import { guideAnchor } from "../lib/guide-anchor";
import { ActionConfirmationProvider } from "./action-confirmation";
import { ToastViewport } from "./action-toast";
import { AnnouncementBanner, NotificationButton, NotificationPanel, NotificationProvider } from "./notifications";
import { PageErrorBoundary } from "./page-error-boundary";

const guidePath = "/panduan";

/** Opens beside the work in a new tab, because leaving a page drops what was typed there. The guide has an anchor for every page. */
function GuideLink({ pathname }: { pathname: string }) {
  const isOpen = pathname === guidePath;
  return (
    <Link className="button button--outline" to={isOpen ? guidePath : `${guidePath}#${guideAnchor(pathname)}`} target={isOpen ? undefined : "_blank"}
      aria-current={isOpen ? "page" : undefined}>
      Panduan{!isOpen && <span className="sr-only"> (tab baru)</span>}
    </Link>
  );
}

export function WorkspaceShell({ title, theme, businessDate, renderNavigation, topbarActions, children }: {
  title: string;
  theme?: string;
  businessDate?: string | null;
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
      <NotificationProvider><ActionConfirmationProvider>
        <a className="skip-link" href="#main-content">Lewati ke konten</a>
        {renderNavigation(sidebarOpen)}
        <div className="app-main">
          <header className="topbar" aria-label="Bilah atas">
            <button className="button button--outline desktop-sidebar-button" type="button" aria-controls="workspace-sidebar"
              aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}>
              <span className="desktop-sidebar-icon" aria-hidden="true" />
              {sidebarOpen ? "Sembunyikan menu" : "Tampilkan menu"}
            </button>
            <div className="topbar__meta">
              {businessDate && <time dateTime={businessDate}>{formatDate(businessDate)}</time>}
              <NotificationButton />
              <GuideLink pathname={pathname} />
              {topbarActions}
            </div>
          </header>
          <main className="content" id="main-content" tabIndex={-1}>
            <AnnouncementBanner />
            <div className="workspace-page" key={pathname}><PageErrorBoundary>{children}</PageErrorBoundary></div>
          </main>
        </div>
        <NotificationPanel />
        <ToastViewport />
      </ActionConfirmationProvider></NotificationProvider>
    </div>
  );
}
