import { useEffect, useState } from "react";
import { EMAIL_CODE_LENGTH, EMAIL_CODE_MINUTES, RESEND_SECONDS } from "../../../shared/accounts";
import { emailCodeProblem } from "../../../shared/field-rules";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";

export function CodeField() {
  return <TextField label={`Kode ${EMAIL_CODE_LENGTH} angka`} name="code" required autoFocus rule={emailCodeProblem} maxLength={EMAIL_CODE_LENGTH}
    className="code-input" inputMode="numeric" autoComplete="one-time-code" hint={`Berlaku ${EMAIL_CODE_MINUTES} menit. Cek juga folder spam.`} />;
}

/** Asks for another code and hands over the token that belongs to it. */
export function ResendCode({ url, body, onSent }: { url: string; body: object; onSent: (token: string) => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  useEffect(() => {
    if (!secondsLeft) return;
    const timer = window.setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  async function resend() {
    const issued = await send<{ token: string }>(url, body);
    if (!issued) return;
    setSecondsLeft(RESEND_SECONDS);
    showToast("success", "Kode baru dikirim. Kode lama tidak bisa dipakai lagi.");
    onSent(issued.token);
  }

  return (
    <button className="button button--outline" type="button" disabled={sending || secondsLeft > 0} onClick={resend}>
      {secondsLeft > 0 ? `Kirim ulang dalam ${secondsLeft} detik` : "Kirim ulang kode"}
    </button>
  );
}
