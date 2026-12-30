import { useEffect } from "react";
import { contactEmailProblem, homeNoticeProblem, serviceHoursProblem, whatsappProblem } from "../../../shared/field-rules";
import { MAX_HOURS_LENGTH, MAX_NOTICE_LENGTH, type SiteSettings } from "../../../shared/site";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { useApiData } from "../../lib/api";
import { AnnouncementPanel } from "./announcement-panel";

function SettingsForm({ site }: { site: SiteSettings }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const { registrationOpen, ...texts } = Object.fromEntries(new FormData(event.currentTarget));
      if (await send("/api/site", { ...texts, registrationOpen: registrationOpen === "on" }, "PUT")) {
        showToast("success", "Pengaturan website tersimpan. Beranda langsung berubah.");
      }
    }}>
      <h2>Beranda dan pendaftaran</h2>
      <TextField label="WhatsApp admin" name="whatsapp" type="tel" rule={whatsappProblem} maxLength={30} defaultValue={site.whatsapp}
        hint="Terlihat oleh semua pengunjung, misalnya 0812-3456-7890. Kosongkan jika tidak dipakai." />
      <TextField label="Email admin" name="email" type="email" rule={contactEmailProblem} maxLength={254} defaultValue={site.email}
        hint="Pakai alamat khusus layanan, bukan email untuk masuk ke halaman admin ini." />
      <TextField label="Jam layanan" name="hours" rule={serviceHoursProblem} maxLength={MAX_HOURS_LENGTH} defaultValue={site.hours}
        hint="Kapan pesan dibalas, misalnya Senin sampai Jumat, 08.00 sampai 16.00." />
      <TextField label="Pemberitahuan di beranda" name="notice" rule={homeNoticeProblem} maxLength={MAX_NOTICE_LENGTH} defaultValue={site.notice}
        hint="Satu kalimat di bagian atas beranda. Kosongkan jika tidak ada." />
      <label className="check-field"><input type="checkbox" name="registrationOpen" defaultChecked={site.registrationOpen} />
        <span>Buka pendaftaran bakery baru<small className="field-hint muted">Jika ditutup, halaman Daftar menampilkan kontak admin. Kamu tetap bisa mendaftarkan bakery sendiri.</small></span></label>
      <SubmitButton sending={sending}>Simpan pengaturan</SubmitButton>
    </form>
  );
}

export function WebsitePage() {
  const { data: site, error, reload } = useApiData<SiteSettings>("/api/site");
  useEffect(() => { document.title = "Pengaturan website · PorsiPas"; }, []);
  return (
    <>
      <PageHeading title="Pengaturan website" description="Atur kontak di beranda, pendaftaran, dan pengumuman untuk semua toko." />
      <div className="two-column-layout">
        <AnnouncementPanel />
        {site ? <SettingsForm site={site} /> : <PageState error={error} retry={reload} />}
      </div>
    </>
  );
}
