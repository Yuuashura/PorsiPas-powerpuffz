import assert from "node:assert/strict";
import { test } from "node:test";
import { announcementDaysProblem, announcementStatus, changedSettings, todayInWesternIndonesia, type Announcement, type SiteSettings } from "../shared/site";
import { ensureSiteSettings } from "../server/site";
import { apiClient, expectStatus, refusal, signIn, signInSuperadmin, withBakery } from "./harness";

const open: SiteSettings = { whatsapp: "", email: "", hours: "", notice: "", registrationOpen: true };
const daysFromToday = (days: number) => new Date(Date.parse(todayInWesternIndonesia()) + days * 86_400_000).toISOString().slice(0, 10);

test("everyone reads the contact of the website and only the admin changes it", () => withBakery(async ({ api, base, pool }) => {
  const visitor = apiClient(base, ""), admin = await signInSuperadmin(pool, base);
  assert.deepEqual(await visitor.get("/site"), open);
  const settings = { whatsapp: " 0812-3456-7890 ", email: "admin@example.test", hours: "Senin sampai Jumat, 08.00 sampai 16.00", notice: "Libur 1 Januari.", registrationOpen: true };
  await expectStatus(visitor, "/site", 401, settings, "PATCH");
  await expectStatus(api, "/site", 403, settings, "PATCH");
  for (const wrong of [{ whatsapp: "08-12" }, { whatsapp: "812-3456-7890" }, { whatsapp: "+62 (0)812-3456-7890" }, { email: "admin" }, { hours: "x".repeat(101) }, { notice: "!!" }, { registrationOpen: "ya" }]) {
    await expectStatus(admin, "/site", 400, { ...settings, ...wrong }, "PATCH");
  }
  await expectStatus(admin, "/site", 200, settings, "PATCH");
  assert.deepEqual(await visitor.get("/site"), { ...settings, whatsapp: "0812-3456-7890" });
  await expectStatus(admin, "/site", 200, open, "PATCH");
  assert.deepEqual(await visitor.get("/site"), open);
}));

test("a tab that was opened earlier only changes what was typed in it", () => withBakery(async ({ base, pool }) => {
  const admin = await signInSuperadmin(pool, base);
  const opened = { ...open, whatsapp: "0812-3456-7890" };
  assert.deepEqual(changedSettings(opened, { ...opened }), {});
  const [closing, noting] = [{ ...opened, registrationOpen: false }, { ...opened, notice: "Libur 1 Januari." }];
  await expectStatus(admin, "/site", 200, opened, "PATCH");
  await expectStatus(admin, "/site", 200, changedSettings(opened, closing), "PATCH");
  const saved = await (await expectStatus(admin, "/site", 200, changedSettings(opened, noting), "PATCH")).json();
  assert.deepEqual(saved, { ...opened, registrationOpen: false, notice: "Libur 1 Januari." });
  assert.deepEqual(await admin.get<SiteSettings>("/site"), saved);
}));

test("the contact in .env fills the settings once and never replaces what the admin saved", () => withBakery(async ({ base, pool }) => {
  await ensureSiteSettings(pool, { whatsapp: " 0812-0000-0001 ", email: "lama@example.test" });
  await ensureSiteSettings(pool, { whatsapp: "0812-0000-0002" });
  assert.deepEqual(await apiClient(base, "").get("/site"), { ...open, whatsapp: "0812-0000-0001", email: "lama@example.test" });
}));

test("a closed registration takes no new shop and lets a started one finish", () => withBakery(async ({ base, pool, mailbox }) => {
  const visitor = apiClient(base, ""), admin = await signInSuperadmin(pool, base);
  const shop = (name: string) => ({ email: `${name}@example.test`, username: name, password: "kata-sandi-toko" });
  const { token } = await (await expectStatus(visitor, "/registration", 202, shop("pertama"))).json();
  await expectStatus(admin, "/site", 200, { ...open, registrationOpen: false }, "PATCH");
  assert.match((await refusal(await expectStatus(visitor, "/registration", 403, shop("kedua")))).message, /sedang ditutup/);
  assert.equal(mailbox.length, 1);
  await expectStatus(visitor, "/registration/confirm", 200, { token, code: /\d{6}/.exec(mailbox[0].subject)?.[0] });
  await expectStatus(admin, "/site", 200, open, "PATCH");
  await expectStatus(visitor, "/registration", 202, shop("kedua"));
}));

test("a shop sees an announcement from its first to its last day and only the admin writes it", () => withBakery(async ({ api, base, pool }) => {
  const admin = await signInSuperadmin(pool, base);
  const today = { message: "Server dimatikan pukul 22.00.", firstDay: daysFromToday(0), lastDay: daysFromToday(1) };
  await expectStatus(api, "/site/announcements", 403, today);
  await expectStatus(api, "/site/announcements", 403);
  for (const wrong of [{ message: " " }, { message: "x".repeat(301) }, { firstDay: "besok" }, { lastDay: daysFromToday(-1) }, { firstDay: daysFromToday(2) }]) {
    await expectStatus(admin, "/site/announcements", 400, { ...today, ...wrong });
  }
  const { id } = await (await expectStatus(admin, "/site/announcements", 201, today)).json();
  await expectStatus(admin, "/site/announcements", 201, { ...today, message: "Minggu depan libur.", firstDay: daysFromToday(3), lastDay: daysFromToday(9) });
  assert.deepEqual((await api.get<Announcement[]>("/announcements")).map(({ message }) => message), [today.message]);
  assert.equal((await admin.get<{ rows: Announcement[] }>("/site/announcements")).rows.length, 2);
  await expectStatus(admin, "/announcements", 403);

  await expectStatus(admin, `/site/announcements/${id}`, 200, {}, "DELETE");
  await expectStatus(admin, `/site/announcements/${id}`, 404, {}, "DELETE");
  assert.deepEqual(await api.get("/announcements"), []);
}));

test("the days of an announcement follow the time zone of the shop", () => withBakery(async ({ api, pool }) => {
  await pool.query("INSERT INTO announcements (message, first_day, last_day) SELECT 'Hari ini saja', day, day FROM (SELECT (now() AT TIME ZONE 'Pacific/Kiritimati')::date AS day) AS far_east");
  await pool.query("UPDATE bakeries SET timezone = 'Pacific/Kiritimati'");
  assert.equal((await api.get<Announcement[]>("/announcements")).length, 1);
  await pool.query("UPDATE bakeries SET timezone = 'Pacific/Niue'");
  assert.equal((await api.get<Announcement[]>("/announcements")).length, 0);
}));

test("the status of an announcement and its days are explained", () => {
  const announcement = { id: "1", message: "Libur", firstDay: "2027-01-02", lastDay: "2027-01-04" };
  assert.deepEqual(["2027-01-01", "2027-01-02", "2027-01-04", "2027-01-05"].map((day) => announcementStatus(announcement, day)), ["Terjadwal", "Tampil", "Tampil", "Selesai"]);
  assert.equal(announcementDaysProblem("2027-01-02", "2027-01-02", "2027-01-02"), "");
  assert.match(announcementDaysProblem("2027-01-03", "2027-01-02", "2027-01-01"), /setelah hari pertama/);
  assert.match(announcementDaysProblem("2026-12-01", "2026-12-02", "2027-01-01"), /sudah lewat/);
});

test("the admin moves a shop to another email and both addresses are told", () => withBakery(async ({ api, base, pool, mailbox }) => {
  const admin = await signInSuperadmin(pool, base), account = { name: "Toko Lain", email: "lama@example.test", password: "kata-sandi-lain" };
  await expectStatus(admin, "/accounts", 201, account);
  const { rows: [{ id }] } = await pool.query("SELECT bakery_id AS id FROM workspace_accounts WHERE email = $1", [account.email]);
  const move = (email: string, status: number) => expectStatus(admin, `/accounts/${id}/email`, status, { email }, "PUT");
  await expectStatus(api, `/accounts/${id}/email`, 403, { email: "baru@example.test" }, "PUT");
  await move("bukan-email", 400);
  assert.equal((await refusal(await move("superadmin@example.test", 409))).field, "email");
  assert.equal((await refusal(await move(account.email, 400))).field, "email");
  await expectStatus(admin, "/accounts/tidak-ada/email", 404, { email: "baru@example.test" }, "PUT");
  assert.equal(mailbox.length, 0);

  assert.equal((await (await move(" BARU@example.test ", 200)).json()).notified, true);
  assert.deepEqual(mailbox.map(({ to }) => to), [account.email, "baru@example.test"]);
  await expectStatus(apiClient(base, ""), "/session/login", 401, { identifier: account.email, password: account.password });
  const shop = await signIn(base, { email: "baru@example.test", password: account.password });
  const history = await shop.get<{ rows: { summary: string }[] }>("/activity?kind=account");
  assert.equal(history.rows[0].summary, "Admin mengganti email");
}));

test("the admin hears it when nobody could be told about the new email", () => withBakery(async ({ base, pool }) => {
  const admin = await signInSuperadmin(pool, base);
  await expectStatus(admin, "/accounts", 201, { name: "Toko Lain", email: "lama@example.test", password: "kata-sandi-lain" });
  const { rows: [{ id }] } = await pool.query("SELECT bakery_id AS id FROM workspace_accounts WHERE email = 'lama@example.test'");
  assert.deepEqual(await (await expectStatus(admin, `/accounts/${id}/email`, 200, { email: "baru@example.test" }, "PUT")).json(), { email: "baru@example.test", notified: false });
}, false, () => Promise.reject(new Error("SMTP mati"))));
