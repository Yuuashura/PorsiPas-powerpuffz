import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { formatDate } from "../lib/format";
import { ActionConfirmationProvider } from "./action-confirmation";
import { ToastViewport } from "./action-toast";
import { GuideLink } from "./guide-link";
import { AnnouncementBanner, NotificationButton, NotificationPanel, NotificationProvider } from "./notifications";
import { PageErrorBoundary } from "./page-error-boundary";

/** Starts a page at its top. The link that was pressed is gone with the page before, so the keyboard and a screen reader go on at the new one. */
function usePageStart(title: string) {
  const { pathname } = useLocation();
  const content = useRef<HTMLElement>(null);
  const shownPath = useRef(pathname);
  useLayoutEffect(() => {
    document.title = `${title} · PorsiPas`;
    window.scrollTo(0, 0);
    if (shownPath.current !== pathname) content.current?.focus({ preventScroll: true });
    shownPath.current = pathname;
  }, [pathname, title]);
  return { pathname, content };
}

export function WorkspaceShell({ title, theme, businessDate, renderNavigation, topbarActions, children }: {
  title: string;
  theme?: string;
  businessDate?: string | null;
  renderNavigation: (sidebarOpen: boolean) => ReactNode;
  topbarActions?: ReactNode;
  children: ReactNode;
}) {
  const { pathname, content } = usePageStart(title);
  const [sidebarOpen, setSidebarOpen] = useState(true);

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
              <GuideLink className="button button--outline" />
              {topbarActions}
            </div>
          </header>
          <main className="content" id="main-content" ref={content} tabIndex={-1} aria-label={title}>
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
