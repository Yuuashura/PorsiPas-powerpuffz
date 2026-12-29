export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const USERNAME_MAX_LENGTH = 30;
export const EMAIL_MAX_LENGTH = 254;
export const EMAIL_CODE_LENGTH = 6;
export const EMAIL_CODE_MINUTES = 10;
export const RESEND_SECONDS = 60;

/** Writes a wait the way people say it, rounded up to whole minutes once it is longer than one. */
export function formatWait(seconds: number) {
  if (seconds < 60) return `${seconds} detik`;
  const minutes = Math.ceil(seconds / 60);
  const parts = [[Math.floor(minutes / 60), "jam"], [minutes % 60, "menit"]] as const;
  return parts.filter(([amount]) => amount > 0).map(([amount, unit]) => `${amount} ${unit}`).join(" ");
}

export type BakeryAccount = { bakeryId: string; bakeryName: string; email: string; username: string | null; active: boolean };
