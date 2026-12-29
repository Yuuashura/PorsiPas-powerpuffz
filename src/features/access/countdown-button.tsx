import type { ComponentProps } from "react";
import { SubmitButton } from "../../components/submit-button";
import { formatCountdown } from "../../lib/format";
import { useSecondsLeft } from "./use-seconds-left";

/** A submit button that counts down instead of sending while a limit runs. Give it a new key for a new limit. */
export function CountdownButton({ lockedUntil = 0, disabled, children, ...button }: ComponentProps<typeof SubmitButton> & { lockedUntil?: number }) {
  const secondsLeft = useSecondsLeft(lockedUntil);
  return (
    <SubmitButton {...button} disabled={disabled || secondsLeft > 0}>
      {secondsLeft > 0 ? `Coba lagi dalam ${formatCountdown(secondsLeft)}` : children}
    </SubmitButton>
  );
}
