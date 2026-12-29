import { readFile } from "node:fs/promises";
import { saveSuperadmin } from "./access/superadmin";
import { connectDatabase } from "./database";

const pool = connectDatabase();
const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
const { SUPERADMIN_EMAIL: email, SUPERADMIN_PASSWORD: password } = process.env;

try {
  await pool.query(`BEGIN; ${schema} COMMIT;`);
  console.log("Struktur database PorsiPas siap.");
  if (email || password) {
    await saveSuperadmin(pool, { email, password });
    console.log("Akun superadmin siap.");
  } else {
    console.log("Superadmin tidak diubah. Isi SUPERADMIN_EMAIL dan SUPERADMIN_PASSWORD di .env untuk membuatnya.");
  }
} finally {
  await pool.end();
}
