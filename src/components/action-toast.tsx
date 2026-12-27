import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import "./action-toast.css";

type ToastTone = "success" | "error" | "warning" | "info";
type ToastMessage = { id: number; tone: ToastTone; text: string };
type ShowToast = (tone: ToastTone, text: string) => { dismiss: () => void };
type ToastContextValue = {
  toast: ToastMessage | null;
  showToast: ShowToast;
  dismissToast: (id: number) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);
const toastLabels: Record<ToastTone, string> = {
  success: "Berhasil",
  error: "Gagal",
  warning: "Perlu diperiksa",
  info: "Informasi",
};
const shortToastDurationMs = 6500;

function useToastContext() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("Notifikasi harus berada di dalam ToastProvider.");
  return context;
}

export function useToast() {
  return useToastContext().showToast;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const lastToastId = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToast((current) => current?.id === id ? null : current);
  }, []);

  const showToast: ShowToast = useCallback((tone, text) => {
    const id = ++lastToastId.current;
    setToast({ id, tone, text });
    return { dismiss: () => dismissToast(id) };
  }, [dismissToast]);

  return (
    <ToastContext.Provider value={{ toast, showToast, dismissToast }}>
      <ToastAnnouncements toast={toast} />
      {children}
    </ToastContext.Provider>
  );
}

function ToastAnnouncements({ toast }: { toast: ToastMessage | null }) {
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
      <div aria-hidden="true">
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
  const { toast, dismissToast } = useToastContext();
  return toast && (
    <div className="action-toast-viewport">
      <ToastCard key={toast.id} toast={toast} dismiss={dismissToast} />
    </div>
  );
}
