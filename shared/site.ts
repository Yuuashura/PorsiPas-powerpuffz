/** What the admin of PorsiPas decides about the public website. A contact that is left empty is not shown. */
export type SiteSettings = { whatsapp: string; email: string; hours: string; notice: string; registrationOpen: boolean };

/** Only these are sent, so a tab that was opened earlier cannot undo what another one saved. */
export const changedSettings = (opened: SiteSettings, typed: SiteSettings) =>
  Object.fromEntries(Object.entries(typed).filter(([name, value]) => value !== opened[name as keyof SiteSettings]));

/** Both days belong to the announcement, in the time zone of the shop that reads it. */
export type Announcement = { id: string; message: string; firstDay: string; lastDay: string };

export const MAX_HOURS_LENGTH = 100;
export const MAX_NOTICE_LENGTH = 200;
export const MAX_ANNOUNCEMENT_LENGTH = 300;

export const registrationClosed = "Pendaftaran sedang ditutup. Hubungi admin PorsiPas jika kamu membutuhkan akun.";

/** Days are written as 2026-12-30, so they can be compared as text. */
export function announcementDaysProblem(firstDay: string, lastDay: string, today: string) {
  if (lastDay < firstDay) return "Hari terakhir harus sama dengan atau setelah hari pertama.";
  return lastDay < today ? "Hari terakhir sudah lewat." : "";
}

/** Indonesia starts its day in the east, so an announcement that has ended in the west has ended everywhere. */
export const todayInWesternIndonesia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export function announcementStatus({ firstDay, lastDay }: Announcement, today: string) {
  if (today < firstDay) return "Terjadwal";
  return today > lastDay ? "Selesai" : "Tampil";
}
