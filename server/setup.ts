import { readFile } from "node:fs/promises";
import { connectDatabase } from "./database";

const pool = connectDatabase();
const [schema, demo, planningDemo] = await Promise.all([
  readFile(new URL("../db/schema.sql", import.meta.url), "utf8"),
  readFile(new URL("../db/demo.sql", import.meta.url), "utf8"),
  readFile(new URL("../db/planning-demo.sql", import.meta.url), "utf8"),
]);

try {
  await pool.query(`BEGIN; ${schema} ${demo} ${planningDemo} COMMIT;`);
  console.log("Struktur database dan data contoh PorsiPas siap.");
} finally {
  await pool.end();
}
