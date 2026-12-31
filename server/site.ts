import type { Request, Router } from "express";
import type { Pool, PoolClient } from "pg";
import { announcementProblem, contactEmailProblem, homeNoticeProblem, serviceHoursProblem, whatsappProblem } from "../shared/field-rules";
import { isBusinessDate } from "../shared/operations";
import { announcementDaysProblem, todayInWesternIndonesia, type Announcement, type SiteSettings } from "../shared/site";
import { requireSuperadmin } from "./access/sessions";
import { withTransaction } from "./database";
import { refuse, trimText } from "./http";
import { sendPage } from "./paging";
import { workspaceId } from "./session-context";

export type Contact = { whatsapp?: string; email?: string };

const nothingSet: SiteSettings = { whatsapp: "", email: "", hours: "", notice: "", registrationOpen: true };
const announcementColumns = `a.id::text, a.message, a.first_day::text AS "firstDay", a.last_day::text AS "lastDay"`;

/** The contact in .env only fills the empty table. From then on the admin changes it on the website page. */
export async function ensureSiteSettings(pool: Pool, { whatsapp = "", email = "" }: Contact) {
  await pool.query("INSERT INTO site_settings (contact_whatsapp, contact_email) VALUES ($1, $2) ON CONFLICT DO NOTHING", [whatsapp.trim(), email.trim()]);
}

export async function readSiteSettings(database: Pool | PoolClient): Promise<SiteSettings> {
  const { rows } = await database.query<SiteSettings>(
    `SELECT contact_whatsapp AS whatsapp, contact_email AS email, contact_hours AS hours, home_notice AS notice,
            registration_open AS "registrationOpen" FROM site_settings`,
  );
  return rows[0] ?? nothingSet;
}

async function saveSiteSettings(client: PoolClient, { whatsapp, email, hours, notice, registrationOpen }: SiteSettings) {
  await client.query(
    `INSERT INTO site_settings (contact_whatsapp, contact_email, contact_hours, home_notice, registration_open) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET contact_whatsapp = $1, contact_email = $2, contact_hours = $3, home_notice = $4, registration_open = $5`,
    [whatsapp, email, hours, notice, registrationOpen],
  );
}

type Input = Record<string, unknown>;

/** Returns the settings that can be stored, or the reason they are refused. */
function parseSettings({ whatsapp, email, hours, notice, registrationOpen }: Input): SiteSettings | string {
  const problem = whatsappProblem(whatsapp) || contactEmailProblem(email) || serviceHoursProblem(hours) || homeNoticeProblem(notice);
  if (problem) return problem;
  if (typeof registrationOpen !== "boolean") return "Pilih apakah pendaftaran dibuka atau ditutup.";
  return { whatsapp: trimText(whatsapp), email: trimText(email), hours: trimText(hours), notice: trimText(notice), registrationOpen };
}

/** Whatever was not sent keeps the value it has now. */
function changeSiteSettings(pool: Pool, changes: Input) {
  return withTransaction(pool, async (client) => {
    await client.query("SELECT 1 FROM site_settings FOR UPDATE");
    const settings = parseSettings({ ...await readSiteSettings(client), ...changes });
    if (typeof settings !== "string") await saveSiteSettings(client, settings);
    return settings;
  });
}

function parseAnnouncement({ message, firstDay, lastDay }: Input): Omit<Announcement, "id"> | string {
  const problem = announcementProblem(message);
  if (problem) return problem;
  if (!isBusinessDate(firstDay) || !isBusinessDate(lastDay)) return "Pilih hari pertama dan hari terakhir.";
  return announcementDaysProblem(firstDay, lastDay, todayInWesternIndonesia()) || { message: trimText(message), firstDay, lastDay };
}

/** Everyone may read the settings, because the home page and the registration form show them. */
export function mountSite(api: Router, pool: Pool) {
  api.get("/site", async (_request, response) => response.json(await readSiteSettings(pool)));
}

export function mountSiteAdmin(api: Router, pool: Pool) {
  api.patch("/site", requireSuperadmin, async (request, response) => {
    const settings = await changeSiteSettings(pool, request.body ?? {});
    return typeof settings === "string" ? refuse(response, settings) : response.json(settings);
  });
  api.get("/site/announcements", requireSuperadmin, (request, response) => sendPage<Announcement>(request, response, pool, {
    text: `SELECT ${announcementColumns} FROM announcements a ORDER BY a.last_day DESC, a.id DESC`, values: [],
  }));
  api.post("/site/announcements", requireSuperadmin, async (request, response) => {
    const announcement = parseAnnouncement(request.body ?? {});
    if (typeof announcement === "string") return refuse(response, announcement);
    const { message, firstDay, lastDay } = announcement;
    const { rows } = await pool.query("INSERT INTO announcements (message, first_day, last_day) VALUES ($1, $2, $3) RETURNING id::text", [message, firstDay, lastDay]);
    return response.status(201).json(rows[0]);
  });
  api.delete("/site/announcements/:id", requireSuperadmin, async (request: Request<{ id: string }>, response) => {
    const { rowCount } = await pool.query("DELETE FROM announcements WHERE id::text = $1", [request.params.id]);
    return rowCount ? response.json({}) : response.status(404).json({ message: "Pengumuman ini sudah dihapus." });
  });
}

/** What the shop has to read today, the latest first. */
export function mountAnnouncements(api: Router, pool: Pool) {
  api.get("/announcements", async (_request, response) => {
    const { rows } = await pool.query<Announcement>(
      `SELECT ${announcementColumns} FROM announcements a JOIN bakeries b ON b.id = $1
       WHERE (now() AT TIME ZONE b.timezone)::date BETWEEN a.first_day AND a.last_day ORDER BY a.first_day DESC, a.id DESC`, [workspaceId(response)],
    );
    return response.json(rows);
  });
}
