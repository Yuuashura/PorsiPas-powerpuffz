import { dayAfter, todayIn } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { SendButton } from "../../../components/submit-button";
import { useApiData } from "../../../lib/api";
import { formatDate } from "../../../lib/format";
import { usePageNavigate } from "../../../lib/page-navigate";
import { useOperationWrite } from "../operations/use-operation-day";

/** A shop that did not open for some days can go straight to today, so those days never pull the forecast down. */
export function NextDay({ closedDate, timezone }: { closedDate: string; timezone: string }) {
  const { data: days, error, reload } = useApiData<string[]>(`/api/operation-days/${closedDate}/next`);
  const { save, sending } = useOperationWrite(closedDate);
  const confirm = useConfirmAction();
  const showToast = useToast();
  const leadTo = usePageNavigate();
  if (!days) return error ? <button className="text-action" type="button" onClick={reload}>Muat ulang pilihan hari</button> : null;
  const [following, today] = days;
  const early = following > dayAfter(todayIn(timezone));

  async function open(nextDate: string) {
    if (nextDate === today && !await confirm({
      title: `Langsung mulai ${formatDate(today)}?`,
      description: "Hari di antaranya dianggap libur. Hari itu tidak masuk laporan dan perkiraan, dan tidak bisa dibuka lagi.",
      confirmLabel: "Mulai hari ini",
    })) return;
    if (early && !await confirm({
      title: `Buka ${formatDate(following)} sekarang?`,
      description: "Tanggal itu belum tiba. Hari yang ditutup tanpa penjualan ikut menurunkan perkiraan, dan hari yang sudah dibuka tidak bisa dibatalkan.",
      confirmLabel: "Buka hari itu",
    })) return;
    if (!await save("next", { nextDate })) return;
    showToast("success", "Hari operasional baru dibuka. Periksa stok pagi.");
    leadTo("/stok-pagi");
  }

  return (
    <>
      <SendButton sending={sending} busyLabel="Membuka…" onSend={() => open(following)}>
        {today ? `Mulai ${formatDate(following)}` : "Mulai hari berikutnya"}
      </SendButton>
      {today && <SendButton className="button button--primary" sending={sending} busyLabel="Membuka…" onSend={() => open(today)}>Mulai hari ini</SendButton>}
    </>
  );
}
