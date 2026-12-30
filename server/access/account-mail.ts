import { EMAIL_CODE_MINUTES } from "../../shared/accounts";

type MailText = { subject: string; text: string };

const ignoreNote = "Abaikan email ini jika kamu tidak memintanya. Jangan berikan kode ini kepada siapa pun.";

export function registrationCodeMail(code: string): MailText {
  return {
    subject: `${code} adalah kode pendaftaran PorsiPas`,
    text: `Masukkan kode ${code} di PorsiPas untuk menyelesaikan pendaftaran.\nKode berlaku ${EMAIL_CODE_MINUTES} menit.\n\n${ignoreNote}`,
  };
}

/** The owner registered an address that already has a shop. The code opens that shop, so the text says what it changes. */
export function existingAccountCodeMail(code: string): MailText {
  return {
    subject: `${code} adalah kode masuk PorsiPas`,
    text: `Email ini sudah punya akun PorsiPas. Masukkan kode ${code} untuk membuka toko yang sudah ada.\n`
      + `Kata sandinya diganti dengan yang baru saja kamu tulis. Data toko tidak berubah.\nKode berlaku ${EMAIL_CODE_MINUTES} menit.\n\n${ignoreNote}`,
  };
}

export function passwordCodeMail(code: string): MailText {
  return {
    subject: `${code} adalah kode reset kata sandi PorsiPas`,
    text: `Masukkan kode ${code} di PorsiPas untuk membuat kata sandi baru.\nKode berlaku ${EMAIL_CODE_MINUTES} menit.\n\n${ignoreNote}`,
  };
}

/** Sent to the current address before anyone may choose another one. */
export function currentEmailCodeMail(code: string): MailText {
  return {
    subject: `${code} adalah kode konfirmasi ganti email PorsiPas`,
    text: `Ada permintaan mengganti email akun PorsiPas kamu. Masukkan kode ${code} di PorsiPas untuk melanjutkan.\nKode berlaku ${EMAIL_CODE_MINUTES} menit.\n\n`
      + "Jika bukan kamu yang memintanya, jangan berikan kode ini kepada siapa pun dan segera ganti kata sandimu.",
  };
}

export function emailChangeCodeMail(code: string): MailText {
  return {
    subject: `${code} adalah kode ganti email PorsiPas`,
    text: `Masukkan kode ${code} di PorsiPas untuk memakai email ini pada akunmu.\nKode berlaku ${EMAIL_CODE_MINUTES} menit.\n\n${ignoreNote}`,
  };
}

/** Sent to the old address, so the owner notices a change they did not make. */
export function emailChangedMail(): MailText {
  return {
    subject: "Email akun PorsiPas kamu diganti",
    text: "Akun PorsiPas yang memakai email ini sekarang memakai email lain.\n\nJika bukan kamu yang menggantinya, segera hubungi admin PorsiPas.",
  };
}

/** Sent to the address the admin moved an account to. */
export function emailAssignedMail(): MailText {
  return {
    subject: "Akun PorsiPas kamu sekarang memakai email ini",
    text: "Admin PorsiPas memindahkan akun tokomu ke email ini. Masuk memakai email ini dan kata sandi yang sama.\n\nAbaikan email ini jika kamu tidak punya akun PorsiPas.",
  };
}

/** Sent instead of a code, so the forms never reveals which addresses already have an account. */
export function existingAccountMail(): MailText {
  return {
    subject: "Email ini sudah terdaftar di PorsiPas",
    text: "Ada yang mencoba memakai email ini untuk akun PorsiPas lain, padahal akunnya sudah ada.\n"
      + "Jika itu kamu, masuk seperti biasa atau pilih Buat kata sandi baru di halaman Masuk.\n\nAbaikan email ini jika bukan kamu.",
  };
}
