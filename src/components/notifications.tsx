import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Announcement } from "../../shared/site";
import { useApiData, type ApiData } from "../lib/api";
import { formatDayRange } from "../lib/format";
import "./notifications.css";

const readKey = "porsipas-pengumuman-dibaca";
const panelId = "notifikasi";
const refreshMs = 5 * 60_000;
/** An announcement ends after some days, so nobody asks for the oldest ids any more. */
const rememberedIds = 100;

type Notifications = { announcements: Announcement[]; unread: Announcement[]; emptyText: string; markRead: (read: Announcement[]) => void };

const NotificationContext = createContext<Notifications>({ announcements: [], unread: [], emptyText: "", markRead: () => undefined });

/** Remembered on this device, so a message that was read does not come back on every page. */
function loadReadIds(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(readKey) ?? "[]");
    return Array.isArray(stored) ? stored.map(String) : [];
  } catch {
    return [];
  }
}

/** Nothing to show can also mean that the server has not answered, for example during the outage an admin has announced. */
function describeEmpty({ data, error }: Pick<ApiData<Announcement[]>, "data" | "error">) {
  if (error) return "Pengumuman belum bisa dimuat. PorsiPas mencoba lagi dalam beberapa menit.";
  return data ? "Belum ada pengumuman dari admin PorsiPas." : "Memuat pengumuman…";
}

/** Messages from the admin of PorsiPas. The banner, the button and the panel all read them here. */
export function NotificationProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = useApiData<Announcement[]>("/api/announcements");
  const announcements = data ?? [];
  const [readIds, setReadIds] = useState(loadReadIds);

  // A shop keeps the app open all day, so a message sent at noon has to reach it without a reload.
  useEffect(() => {
    const timer = setInterval(reload, refreshMs);
    return () => clearInterval(timer);
  }, [reload]);

  function markRead(read: Announcement[]) {
    // The guide opens in a second tab, which may have marked other messages meanwhile, also ones this tab has not loaded yet.
    const next = [...new Set([...loadReadIds(), ...readIds, ...read.map(({ id }) => id)])].slice(-rememberedIds);
    setReadIds(next);
    try {
      localStorage.setItem(readKey, JSON.stringify(next));
    } catch {
      // Storage can be blocked or full. The message then counts as read until the next reload.
    }
  }

  const unread = announcements.filter(({ id }) => !readIds.includes(id));
  return <NotificationContext value={{ announcements, unread, emptyText: describeEmpty({ data, error }), markRead }}>{children}</NotificationContext>;
}

/** Stands in the top bar of a desktop and in the menu bar of a phone. Both open the same panel. */
export function NotificationButton() {
  const { unread } = useContext(NotificationContext);
  return (
    <button className="button button--outline notification-button" type="button" popoverTarget={panelId}
      aria-label={unread.length ? `Notifikasi, ${unread.length} belum dibaca` : "Notifikasi"}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 9.5a6 6 0 0 1 12 0c0 5.5 2.5 7 2.5 7h-17s2.5-1.5 2.5-7Z" />
        <path d="M10 20.5a2.3 2.3 0 0 0 4 0" />
      </svg>
      {unread.length > 0 && <span className="notification-button__count" aria-hidden="true">{unread.length}</span>}
    </button>
  );
}

/** Everything the admin wrote that still counts today. Closing the panel marks it as read. */
export function NotificationPanel() {
  const { announcements, unread, emptyText, markRead } = useContext(NotificationContext);
  return (
    <section className="notification-panel" id={panelId} popover="auto" aria-labelledby={`${panelId}-title`}
      onToggle={(event) => { if (event.newState === "closed" && unread.length) markRead(announcements); }}>
      <h2 id={`${panelId}-title`}>Notifikasi</h2>
      {announcements.length === 0 && <p className="muted">{emptyText}</p>}
      <ul>
        {announcements.map((announcement) => (
          <li key={announcement.id}>
            {unread.includes(announcement) && <strong className="notification-panel__new">Baru</strong>}
            <p>{announcement.message}</p>
            <small className="muted">{formatDayRange(announcement.firstDay, announcement.lastDay)}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Stands above the page until someone closes it or reads it in the panel. */
export function AnnouncementBanner() {
  const { unread, markRead } = useContext(NotificationContext);
  return unread.map((announcement) => (
    <aside className="notice announcement" key={announcement.id} aria-label="Pengumuman dari admin PorsiPas">
      <p><strong>Pengumuman.</strong> {announcement.message}</p>
      <button className="text-action" type="button" onClick={() => markRead([announcement])}>Tutup</button>
    </aside>
  ));
}
