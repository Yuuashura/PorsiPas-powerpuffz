import { useState } from "react";
import { announcementProblem } from "../../../shared/field-rules";
import { dayAfter } from "../../../shared/operations";
import { announcementDaysProblem, announcementStatus, MAX_ANNOUNCEMENT_LENGTH, todayInWesternIndonesia, type Announcement } from "../../../shared/site";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { DateField } from "../../components/date-field";
import { DeleteButton } from "../../components/delete-button";
import { TextField } from "../../components/form-field";
import { PagedList } from "../../components/paged-list";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { formatDayRange } from "../../lib/format";
import { usePages } from "../../lib/use-pages";

function AnnouncementForm({ onSent }: { onSent: () => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const today = todayInWesternIndonesia();
  // The day is already over in the east when an admin writes late at night, so a message runs until tomorrow unless told otherwise.
  const tomorrow = dayAfter(today);
  const [firstDay, setFirstDay] = useState(today);
  const [lastDay, setLastDay] = useState(tomorrow);
  return (
    <form className="form-stack" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!await send("/api/site/announcements", Object.fromEntries(new FormData(form)))) return;
      form.reset();
      setFirstDay(today);
      setLastDay(tomorrow);
      showToast("success", "Pengumuman tersimpan. Toko melihatnya pada tanggal yang kamu pilih.");
      onSent();
    }}>
      <TextField label="Isi pengumuman" name="message" required rule={announcementProblem} maxLength={MAX_ANNOUNCEMENT_LENGTH}
        hint="Tampil di atas halaman dan di lonceng notifikasi setiap toko, misalnya: Server dimatikan malam ini pukul 22.00 sampai 23.00." />
      <div className="field-grid">
        <DateField label="Hari pertama" name="firstDay" required value={firstDay} today={today} onChange={setFirstDay} />
        <DateField label="Hari terakhir" name="lastDay" required value={lastDay} today={today} min={firstDay > today ? firstDay : today} onChange={setLastDay}
          hint="Mengikuti tanggal di zona waktu setiap toko." rule={(day) => announcementDaysProblem(firstDay, day, today)} />
      </div>
      <SubmitButton sending={sending}>Kirim pengumuman</SubmitButton>
    </form>
  );
}

function AnnouncementRow({ announcement, onDeleted }: { announcement: Announcement; onDeleted: () => void }) {
  const { id, message, firstDay, lastDay } = announcement;
  const status = announcementStatus(announcement, todayInWesternIndonesia());
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();

  async function remove() {
    if (!await confirm({ title: "Hapus pengumuman ini?", description: `“${message}” hilang dari semua toko dalam beberapa menit.`, confirmLabel: "Hapus pengumuman", destructive: true })) return;
    if (!await send(`/api/site/announcements/${id}`, {}, "DELETE")) return;
    showToast("success", "Pengumuman dihapus.");
    onDeleted();
  }

  return (
    <li>
      <div className="account-list__identity">
        <strong>{message}</strong>
        <span className="muted">{formatDayRange(firstDay, lastDay)}</span>
      </div>
      <span className={status === "Tampil" ? "stock-badge stock-badge--ready" : "stock-badge"}>{status}</span>
      <DeleteButton label={`Hapus pengumuman ${message}`} disabled={sending} onClick={remove} />
    </li>
  );
}

export function AnnouncementPanel() {
  const list = usePages<Announcement>("/api/site/announcements");
  return (
    <section className="panel">
      <h2>Pengumuman untuk semua toko</h2>
      <AnnouncementForm onSent={list.reload} />
      <h3>Pengumuman tersimpan</h3>
      <PagedList list={list} label="pengumuman" empty={<p>Belum ada pengumuman.</p>}>
        {(announcements) => <ul className="account-list">
          {announcements.map((announcement) => <AnnouncementRow key={announcement.id} announcement={announcement} onDeleted={list.reload} />)}
        </ul>}
      </PagedList>
    </section>
  );
}
