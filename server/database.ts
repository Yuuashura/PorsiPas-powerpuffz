import { Pool } from "pg";

export function connectDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Isi DATABASE_URL di .env sebelum menjalankan PorsiPas.");
  }

  return new Pool({ connectionString, connectionTimeoutMillis: 3000 });
}
