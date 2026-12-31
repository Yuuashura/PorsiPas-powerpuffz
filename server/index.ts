import express from "express";
import { fileURLToPath } from "node:url";
import { createApi } from "./api";
import { connectDatabase } from "./database";
import { protectResponses, serveBuild } from "./frontend";
import { createMailSender } from "./mailer";
import { prepareUntilReady } from "./prepare-database";

const production = process.argv.includes("--production");
const app = express();
app.disable("x-powered-by");
// Behind a hosting proxy this keeps request limits per visitor and marks the session cookie as HTTPS only.
app.set("trust proxy", Number(process.env.TRUSTED_PROXIES ?? 0));
app.use(protectResponses);
const pool = connectDatabase();
const { SUPERADMIN_EMAIL: email, SUPERADMIN_PASSWORD: password, VITE_ADMIN_WHATSAPP: whatsapp, VITE_ADMIN_EMAIL: contactEmail } = process.env;
const prepared = prepareUntilReady(pool, { email, password, contact: { whatsapp, email: contactEmail } });
// The home page works without a database. Requests for data wait for the first check, because the tables may still be on their way.
app.use("/api", (_request, _response, next) => { void prepared.then(() => next()); }, createApi(pool, createMailSender(production)));

if (production) {
  serveBuild(app, fileURLToPath(new URL("../dist", import.meta.url)));
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT ?? 5173);
// Express calls this once, also when the port is taken.
app.listen(port, "127.0.0.1", (error) => {
  if (error) {
    console.error(error.message);
    process.exit(1);
  }
  console.log(`PorsiPas siap di http://127.0.0.1:${port}`);
});
