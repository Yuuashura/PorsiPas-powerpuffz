import type { ReactNode, RefObject } from "react";

/** Settings share a name, so the browser keeps only one of them open. */
export function AccountSetting({ setting, label, value, open, className, children }: {
  setting: RefObject<HTMLDetailsElement | null>; label: string; value: string; open?: boolean; className?: string; children: ReactNode;
}) {
  return (
    <details className={`account-setting animated-details${className ? ` ${className}` : ""}`} name="account-setting" ref={setting} open={open}>
      <summary><span>{label}</span><strong>{value}</strong><span className="account-setting__action">Ganti</span></summary>
      {children}
    </details>
  );
}

export function closeSetting(setting: HTMLDetailsElement | null) {
  if (!setting) return;
  setting.open = false;
  setting.querySelector("summary")?.focus();
}
