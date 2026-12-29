export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const USERNAME_MAX_LENGTH = 30;
export const EMAIL_CODE_LENGTH = 6;
export const EMAIL_CODE_MINUTES = 10;
export const RESEND_SECONDS = 60;

export type BakeryAccount = { bakeryId: string; bakeryName: string; email: string; username: string | null; active: boolean };
