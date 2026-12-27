import { useJsonAction } from "../lib/use-json-action";
import { useConfirmAction } from "./action-confirmation";

export function LogoutButton({ onLogout, onLogoutConfirmed, className = "button button--outline" }: {
  onLogout: () => void; onLogoutConfirmed?: () => void; className?: string;
}) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();

  async function logout() {
    if (!await confirm({
      title: "Keluar dari PorsiPas?",
      description: "Setelah keluar, kamu akan kembali ke halaman Masuk.",
      confirmLabel: "Ya, keluar",
    })) return;
    onLogoutConfirmed?.();
    if (await send<{ signedIn: false }>("/api/session/logout")) onLogout();
  }

  return (
    <button className={className} type="button" disabled={sending} onClick={logout}>
      {sending ? "Keluar…" : "Keluar"}
    </button>
  );
}
