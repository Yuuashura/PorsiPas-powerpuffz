import express from "express";
import { fileURLToPath } from "node:url";
import { createApi } from "./api";
import { connectDatabase } from "./database";

const app = express();
app.disable("x-powered-by");
app.use("/api", createApi(connectDatabase()));

if (process.argv.includes("--production")) {
  const dist = fileURLToPath(new URL("../dist", import.meta.url));
  app.use(express.static(dist));
  app.get(["/", "/ganti-shift", "/stok-pagi", "/perkiraan", "/rencana-produksi", "/produksi", "/penjualan", "/tutup-hari", "/roti-kering",
    "/persediaan", "/persediaan/tambah", "/masuk", "/siapkan", "/produk", "/produk/tambah", "/produk/:code", "/laporan", "/pengaturan",
    "/panduan"], (_request, response) => {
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
