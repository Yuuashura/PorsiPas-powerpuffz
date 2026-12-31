import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BreadDoodle } from "./bread-doodles";
import "./action-toast.css";

type ToastTone = "success" | "error" | "warning" | "info";
type ToastMessage = { id: number; tone: ToastTone; text: string };
type ShowToast = (tone: ToastTone, text: string) => { dismiss: () => void };
type ToastActions = { showToast: ShowToast; dismissToast: (id: number) => void };

const ToastContext = createContext<ToastMessage | null>(null);
const ToastActionsContext = createContext<ToastActions | null>(null);
const toastLabels: Record<ToastTone, string> = {
  success: "Berhasil",
  error: "Gagal",
  warning: "Perlu diperiksa",
  info: "Informasi",
};
const shortToastDurationMs = 6500;

function useToastActions() {
  const actions = useContext(ToastActionsContext);
  if (!actions) throw new Error("Notifikasi harus berada di dalam ToastProvider.");
  return actions;
}

export function useToast() {
  return useToastActions().showToast;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const lastToastId = useRef(0);

  // The actions never change, so a toast does not render every form that could show one.
  const actions = useMemo<ToastActions>(() => {
    const dismissToast = (id: number) => setToast((current) => current?.id === id ? null : current);
    return {
      dismissToast,
      showToast(tone, text) {
        lastToastId.current += 1;
        const id = lastToastId.current;
        setToast({ id, tone, text });
        return { dismiss: () => dismissToast(id) };
      },
    };
  }, []);

  return (
    <ToastActionsContext value={actions}>
      <ToastContext value={toast}>
        <ToastAnnouncements />
        {children}
      </ToastContext>
    </ToastActionsContext>
  );
}

/** An open dialog silences the page behind it, so every dialog brings its own copy. */
export function ToastAnnouncements() {
  const toast = useContext(ToastContext);
  const announcement = toast ? `${toastLabels[toast.tone]}. ${toast.text}` : "";
  return (
    <>
      <div className="sr-only" role="status" aria-atomic="true">
        {toast && toast.tone !== "error" && <span key={toast.id}>{announcement}</span>}
      </div>
      <div className="sr-only" role="alert" aria-atomic="true">
        {toast?.tone === "error" && <span key={toast.id}>{announcement}</span>}
      </div>
    </>
  );
}

function ToastCard({ toast, dismiss }: { toast: ToastMessage; dismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { id, tone, text } = toast;

  useEffect(() => {
    if (hovered || focused || tone === "error" || tone === "warning") return;
    const timeout = window.setTimeout(() => dismiss(id), shortToastDurationMs);
    return () => window.clearTimeout(timeout);
  }, [dismiss, focused, hovered, id, tone]);

  return (
    <div className="action-toast" data-tone={tone}
      onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      {tone === "success" && <BreadDoodle bread="bun" />}
      <div className="action-toast__text" aria-hidden="true">
        <strong>{toastLabels[tone]}</strong>
        <p>{text}</p>
      </div>
      <button type="button" className="action-toast__close" aria-label="Tutup notifikasi" onClick={() => dismiss(id)}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

export function ToastViewport() {
  const toast = useContext(ToastContext);
  const { dismissToast } = useToastActions();
  return toast && (
    <div className="action-toast-viewport">
      <ToastCard key={toast.id} toast={toast} dismiss={dismissToast} />
    </div>
  );
}
