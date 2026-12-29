import express from "express";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./api";
import { connectDatabase } from "./database";
import { createMailSender } from "./mailer";

const production = process.argv.includes("--production");
const app = express();
app.disable("x-powered-by");
// Behind a hosting proxy this keeps request limits per visitor and marks the session cookie as HTTPS only.
app.set("trust proxy", Number(process.env.TRUSTED_PROXIES ?? 0));
app.use("/api", createApi(connectDatabase(), createMailSender(production)));

if (production) {
  const dist = fileURLToPath(new URL("../dist", import.meta.url));
  app.use(express.static(dist));
  // React decides which pages exist. A missing file must stay a 404 instead of answering with the page.
  app.use((request, response, next) => {
    if (request.method !== "GET" || extname(request.path)) return next();
    response.sendFile("index.html", { root: dist });
  });
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT ?? 5173);
const server = app.listen(port, "127.0.0.1", () => {
  console.log(`PorsiPas siap di http://127.0.0.1:${port}`);
});
server.once("error", (error) => {
  console.error(error.message);
  process.exit(1);
});
