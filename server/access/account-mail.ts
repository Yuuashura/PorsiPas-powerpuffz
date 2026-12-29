import { EMAIL_CODE_MINUTES } from "../../shared/accounts";

type MailText = { subject: string; text: string };

const ignoreNote = "Abaikan email ini jika kamu tidak memintanya. Jangan berikan kode ini kepada siapa pun.";

export function registrationCodeMail(code: string): MailText {
  return {
    subject: `${code} adalah kode pendaftaran PorsiPas`,
    text: `Masukkan kode ${code} di PorsiPas untuk menyelesaikan pendaftaran.\nKode berlaku ${EMAIL_CODE_MINUTES} menit.\n\n${ignoreNote}`,
  };
}

export function passwordCodeMail(code: string): MailText {
  return {
    subject: `${code} adalah kode reset kata sandi PorsiPas`,
    text: `Masukkan kode ${code} di PorsiPas untuk membuat kata sandi baru.\nKode berlaku ${EMAIL_CODE_MINUTES} menit.\n\n${ignoreNote}`,
  };
}

/** Sent instead of a code, so the registration form never reveals which addresses already have an account. */
export function existingAccountMail(): MailText {
  return {
    subject: "Email ini sudah terdaftar di PorsiPas",
    text: "Ada yang mencoba mendaftar PorsiPas dengan email ini, padahal akunnya sudah ada.\n"
      + "Jika itu kamu, masuk seperti biasa atau pilih Lupa kata sandi di halaman Masuk.\n\nAbaikan email ini jika bukan kamu.",
  };
}
