import { formatCountdown } from "../../lib/format";
import { useSecondsLeft } from "./use-seconds-left";

/** The main button of a form. While a limit runs it counts down instead of sending. Give it a new key for a new limit. */
export function CountdownButton({ label, disabled, lockedUntil = 0 }: { label: string; disabled: boolean; lockedUntil?: number }) {
  const secondsLeft = useSecondsLeft(lockedUntil);
  return (
    <button className="button button--primary" type="submit" disabled={disabled || secondsLeft > 0}>
      {secondsLeft > 0 ? `Coba lagi dalam ${formatCountdown(secondsLeft)}` : label}
    </button>
  );
}
