import { useToast } from "../../components/action-toast";
import { formatCountdown } from "../../lib/format";
import { useJsonAction } from "../../components/use-json-action";
import { newCodeRequest, type CodeRequest } from "./code-request";
import { useSecondsLeft } from "./use-seconds-left";

/** Asks for another code and hands over the request that belongs to it. */
export function ResendCode({ url, body, request, onRenewed }: {
  url: string; body: object; request: CodeRequest; onRenewed: (request: CodeRequest) => void;
}) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const { email, resendAt, lock } = request;
  const secondsLeft = useSecondsLeft(Math.max(resendAt, lock?.until ?? 0));

  async function resend() {
    const issued = await send<{ token: string; email?: string }>(url, body);
    if (!issued) return;
    showToast("success", "Kode baru dikirim. Kode lama tidak bisa dipakai lagi.");
    onRenewed(newCodeRequest(issued.token, issued.email ?? email, lock));
  }

  return (
    <button className="button button--outline" type="button" disabled={sending || secondsLeft > 0} onClick={resend}>
      {secondsLeft > 0 ? `Kirim ulang dalam ${formatCountdown(secondsLeft)}` : "Kirim ulang kode"}
    </button>
  );
}
