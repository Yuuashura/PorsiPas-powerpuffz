import { createTransport } from "nodemailer";

export type Mail = { to: string; subject: string; text: string };
export type SendMail = (mail: Mail) => Promise<void>;

function gmailSender(user: string, appPassword: string): SendMail {
  const transport = createTransport({
    service: "gmail",
    // Google shows the app password in groups of four letters, and people copy the spaces along.
    auth: { user, pass: appPassword.replace(/\s/g, "") },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
  return async (mail) => { await transport.sendMail({ from: { name: "PorsiPas", address: user }, ...mail }); };
}

const terminalSender: SendMail = async ({ to, subject, text }) => {
  console.log(`\nEmail untuk ${to}\n${subject}\n\n${text}\n`);
};

const missingSender: SendMail = async () => {
  throw new Error("GMAIL_USER dan GMAIL_APP_PASSWORD belum diisi di .env.");
};

/** Without Gmail settings, development prints the mail so codes can still be tried. Production must never print them. */
export function createMailSender(production: boolean): SendMail {
  const { GMAIL_USER: user, GMAIL_APP_PASSWORD: appPassword } = process.env;
  if (user && appPassword) return gmailSender(user, appPassword);
  console.warn(production ? "GMAIL_USER dan GMAIL_APP_PASSWORD belum diisi. Pendaftaran dan reset kata sandi tidak bisa mengirim kode."
    : "GMAIL_USER dan GMAIL_APP_PASSWORD belum diisi. Kode verifikasi ditampilkan di terminal ini.");
  return production ? missingSender : terminalSender;
}
