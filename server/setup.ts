import { saveSuperadmin } from "./access/superadmin";
import { connectDatabase } from "./database";
import { prepareDatabase } from "./prepare-database";

const pool = connectDatabase();
const { SUPERADMIN_EMAIL: email, SUPERADMIN_PASSWORD: password } = process.env;

try {
  console.log(await prepareDatabase(pool, true));
  if (email || password) {
    await saveSuperadmin(pool, { email, password });
    console.log("Akun superadmin siap.");
  } else {
    console.log("Superadmin tidak diubah. Isi SUPERADMIN_EMAIL dan SUPERADMIN_PASSWORD di .env untuk membuatnya.");
  }
} finally {
  await pool.end();
}
