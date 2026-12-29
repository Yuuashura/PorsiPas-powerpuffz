import { useEffect, useEffectEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { useJsonAction } from "../../lib/use-json-action";
import { AccessLayout } from "./access-layout";
import { newCodeRequest, newLock, type CodeRequest, type Lock } from "./code-request";
import { CountdownButton } from "./countdown-button";
import { PasswordField } from "./password-field";
import { readSignInState, type SignInState } from "./sign-in-state";
import { useLockMessage } from "./use-seconds-left";
import { VerificationDialog } from "./verification-dialog";

type SignInAnswer = { signedIn: true } | { token: string; email: string };

function LockNotice({ lock }: { lock: Lock }) {
  const message = useLockMessage(lock);
  return message && <p className="notice notice--error" role="alert">{message}</p>;
}

export function SignInPage({ onSignedIn }: { onSignedIn: () => void }) {
  const { send, sending, refusal } = useJsonAction();
  const showToast = useToast();
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const { verification, lock } = readSignInState(state);
  const [identifier, setIdentifier] = useState(lock?.identifier ?? "");

  // The history entry keeps the open dialog and the countdown through a reload.
  const keep = (next: SignInState | null) => navigate({ pathname, search }, { replace: true, state: next });
  const keepRequest = (request: CodeRequest) => keep({ verification: request });

  const startLock = useEffectEvent((message: string, seconds: number) => keep({ lock: { ...newLock(message, seconds), identifier } }));
  useEffect(() => { if (refusal?.retryAfter) startLock(refusal.message, refusal.retryAfter); }, [refusal]);

  return (
    <AccessLayout title="Masuk" intro="Buka ruang kerja bakery dan lihat rencana hari ini."
      help={<>
        <p>Belum punya akun? <Link to="/daftar">Daftarkan bakery</Link></p>
        <p>Tidak ingat kata sandi? <Link to="/lupa-kata-sandi">Buat kata sandi baru</Link></p>
      </>}>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const answer = await send<SignInAnswer>("/api/session/login", Object.fromEntries(new FormData(event.currentTarget)));
        if (!answer) return;
        if ("token" in answer) return keepRequest(newCodeRequest(answer.token, answer.email));
        showToast("success", "Kamu sudah masuk ke PorsiPas.");
        onSignedIn();
      }}>
        <TextField label="Email atau username" name="identifier" required rule={(value) => value.trim() ? "" : "Email atau username wajib diisi."}
          maxLength={254} autoComplete="username" autoCapitalize="none" spellCheck={false} value={identifier}
          onChange={(event) => {
            setIdentifier(event.target.value);
            // The limit belongs to one account, so another one may be tried right away.
            if (lock) keep(null);
          }} />
        <PasswordField label="Kata sandi" />
        {lock && <LockNotice key={`notice ${lock.until}`} lock={lock} />}
        <CountdownButton key={lock?.until} sending={sending} busyLabel="Memproses…" lockedUntil={lock?.until}>Masuk</CountdownButton>
      </form>
      {verification && <VerificationDialog request={verification} onRequestChange={keepRequest} onSignedIn={onSignedIn} onClose={() => keep(null)} />}
    </AccessLayout>
  );
}
