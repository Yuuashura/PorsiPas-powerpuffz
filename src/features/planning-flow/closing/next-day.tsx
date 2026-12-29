import { useNavigate } from "react-router-dom";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageState } from "../../../components/page-state";
import { useApiData } from "../../../lib/api";
import { formatDate } from "../../../lib/format";
import { useOperationWrite } from "../operations/use-operation-day";

/** A shop that did not open for some days can go straight to today, so those days never pull the forecast down. */
export function NextDay({ closedDate }: { closedDate: string }) {
  const { data: days, error, reload } = useApiData<string[]>(`/api/operation-days/${closedDate}/next`);
  const { save, sending } = useOperationWrite(closedDate);
  const confirm = useConfirmAction();
  const showToast = useToast();
  const navigate = useNavigate();
  if (!days) return <PageState error={error} retry={reload} />;
  const [following, today] = days;

  async function open(nextDate: string) {
    if (nextDate === today && !await confirm({
      title: `Langsung mulai ${formatDate(today)}?`,
      description: "Hari di antaranya dianggap libur. Hari itu tidak masuk laporan dan perkiraan, dan tidak bisa dibuka lagi.",
      confirmLabel: "Mulai hari ini",
    })) return;
    if (!await save("next", { nextDate })) return;
    showToast("success", "Hari operasional baru dibuka. Periksa stok pagi.");
    navigate("/stok-pagi");
  }

  return (
    <>
      <button className="button button--outline" type="button" disabled={sending} onClick={() => open(following)}>
        {today ? `Mulai ${formatDate(following)}` : "Mulai hari berikutnya"}
      </button>
      {today && <button className="button button--primary" type="button" disabled={sending} onClick={() => open(today)}>Mulai hari ini</button>}
    </>
  );
}
