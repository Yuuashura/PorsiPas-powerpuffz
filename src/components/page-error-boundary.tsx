import { Component, type ReactNode } from "react";
import { PageState } from "./page-state";

/** React only offers this as a class. Without it, one error while drawing a page leaves the whole screen white. */
export class PageErrorBoundary extends Component<{ wholePage?: boolean; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { wholePage, children } = this.props;
    if (!this.state.failed) return children;
    // The page may ask for files that an update has replaced. Loading it again fetches the new ones.
    const state = <PageState error="Halaman ini belum dapat ditampilkan. Muat ulang untuk mencoba versi terbaru." retry={() => window.location.reload()} />;
    return wholePage ? <main className="planning-theme session-check">{state}</main> : state;
  }
}
