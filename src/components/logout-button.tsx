import { useJsonAction } from "../lib/use-json-action";
import { useConfirmAction } from "./action-confirmation";

export function LogoutButton({ onLogout, className = "button button--outline" }: {
  onLogout: () => void; className?: string;
}) {
  const confirm = useConfirmAction();
  const { send, sending, error } = useJsonAction();

  async function logout() {
    if (!await confirm({
      title: "Keluar dari PorsiPas?",
      description: "Setelah keluar, kamu akan kembali ke halaman Masuk.",
      confirmLabel: "Ya, keluar",
    })) return;
    if (await send<{ signedIn: false }>("/api/session/logout")) onLogout();
  }

  return (
    <>
      <button className={className} type="button" disabled={sending} onClick={logout}>
        {sending ? "Keluar…" : "Keluar"}
      </button>
      {error && <p className="notice notice--error" role="alert">Belum berhasil keluar. {error}</p>}
    </>
  );
}
