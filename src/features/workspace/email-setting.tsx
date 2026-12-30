import { useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "../../components/action-toast";
import { SubmitButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { EmailField } from "../access/account-fields";
import { CodeForm } from "../access/code-form";
import { newCodeRequest, type CodeRequest } from "../access/code-request";
import { AccountSetting, closeSetting } from "./account-setting";
import { emailChangeState, readEmailChange, type EmailChange } from "./email-change";

type Keep = (next: EmailChange | null) => void;
type IssuedCode = { token: string; email: string };

function StepText({ step, children }: { step: number; children: ReactNode }) {
  return <p><strong>Langkah {step} dari 3.</strong> {children}</p>;
}

/** Every change starts here, also one that took too long. */
function StartStep({ keep, children }: { keep: Keep; children: ReactNode }) {
  const { send, sending } = useJsonAction();
  return (
    <form className="operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const issued = await send<IssuedCode>("/api/account/email/current");
      if (issued) keep({ proof: null, request: newCodeRequest(issued.token, issued.email) });
    }}>
      {children}
      <SubmitButton sending={sending} busyLabel="Mengirim…">Kirim kode ke email sekarang</SubmitButton>
      <small className="muted">Tidak bisa membuka email ini lagi? Minta admin PorsiPas menggantinya.</small>
    </form>
  );
}

function CurrentCodeStep({ request, keep }: { request: CodeRequest; keep: Keep }) {
  return (
    <>
      <StepText step={1}>Masukkan kode yang dikirim ke <strong>{request.email}</strong>, emailmu yang sekarang.</StepText>
      <CodeForm url="/api/account/email/current/confirm" resend={{ url: "/api/account/email/current", body: {} }} request={request}
        submitLabel="Lanjut ke email baru" submitWhenFull onRequestChange={(next) => keep({ proof: null, request: next })}
        onConfirmed={() => keep({ proof: request.token, request: null })}>
        <CancelButton keep={keep} />
      </CodeForm>
    </>
  );
}

function NewAddressStep({ proof, keep }: { proof: string; keep: Keep }) {
  const { send, sending, refusalOf, clearFailure } = useJsonAction();
  const expired = refusalOf("proof");
  if (expired) return <StartStep keep={keep}><p role="alert">{expired}</p></StartStep>;
  return (
    <form className="operation-editor" onInput={clearFailure} onSubmit={async (event) => {
      event.preventDefault();
      const email = String(new FormData(event.currentTarget).get("email")).trim();
      const issued = await send<{ token: string }>("/api/account/email", { email, proof });
      if (issued) keep({ proof, request: newCodeRequest(issued.token, email) });
    }}>
      <StepText step={2}>Email sekarang sudah dikonfirmasi. Tulis email penggantinya.</StepText>
      <EmailField label="Email baru" refusal={refusalOf("email")} autoFocus />
      <SubmitButton sending={sending} busyLabel="Mengirim…">Kirim kode ke email baru</SubmitButton>
      <CancelButton keep={keep} />
    </form>
  );
}

function NewCodeStep({ proof, request, keep, onChanged }: { proof: string; request: CodeRequest; keep: Keep; onChanged: () => void }) {
  return (
    <>
      <StepText step={3}>Masukkan kode yang dikirim ke <strong>{request.email}</strong>. Emailmu berganti setelah kodenya benar.
        Jika alamat itu sudah punya akun, isinya pemberitahuan, bukan kode.</StepText>
      <CodeForm url="/api/account/email/confirm" resend={{ url: "/api/account/email/resend", body: { token: request.token } }} request={request}
        submitLabel="Ganti email" submitWhenFull onRequestChange={(next) => keep({ proof, request: next })} onConfirmed={onChanged}>
        <button className="button button--outline" type="button" onClick={() => keep({ proof, request: null })}>Tulis alamat lain</button>
      </CodeForm>
    </>
  );
}

function CancelButton({ keep }: { keep: Keep }) {
  return <button className="button button--outline" type="button" onClick={() => keep(null)}>Batal ganti email</button>;
}

/** What has to happen next follows from what is already known. */
function EmailSteps({ email, change: { proof, request }, keep, onChanged }: { email: string; change: EmailChange; keep: Keep; onChanged: () => void }) {
  if (proof !== null) {
    return request ? <NewCodeStep proof={proof} request={request} keep={keep} onChanged={onChanged} />
      : <NewAddressStep proof={proof} keep={keep} />;
  }
  if (request) return <CurrentCodeStep request={request} keep={keep} />;
  return (
    <StartStep keep={keep}>
      <p>Untuk memastikan ini kamu, kodenya kami kirim ke <strong>{email}</strong> dulu. Email baru ditulis setelah kode itu benar.</p>
    </StartStep>
  );
}

/** Two codes: the first proves who is asking, the second proves that the new address can be read. */
export function EmailSetting({ email, onChanged }: { email: string; onChanged: () => void }) {
  const showToast = useToast();
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const setting = useRef<HTMLDetailsElement>(null);
  const change = readEmailChange(state);

  function keep(next: EmailChange | null) {
    // Sending a mail takes a moment. Someone who has opened another page by then must not be pulled back here.
    if (!setting.current) return;
    navigate({ pathname, search }, { replace: true, state: next && emailChangeState(next) });
    if (!next) closeSetting(setting.current);
  }

  function changed() {
    showToast("success", "Email diganti. Pakai email baru saat masuk berikutnya.");
    keep(null);
    onChanged();
  }

  return (
    <AccountSetting setting={setting} label="Email" value={email} open={change.proof !== null || change.request !== null}>
      <EmailSteps email={email} change={change} keep={keep} onChanged={changed} />
    </AccountSetting>
  );
}
