
import { Pool, types } from "pg";
import dotenv from "dotenv";

dotenv.config();

// Interpret timestamp-without-time-zone values as UTC.
types.setTypeParser(1114, (value: string) => {
  return new Date(`${value.replace(" ", "T")}Z`);
});

// Use DATABASE_URL when available; otherwise use DB_* variables.
const connection = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
    }
  : {
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || "postgres",
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || "invenza_db",
    };

const pool = new Pool({
  ...connection,

  // Configure UTC when PostgreSQL creates each connection.
  options: "-c timezone=UTC",

  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on("connect", () => {
  console.log("PostgreSQL connected successfully!");
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL error:", error);
});

export default pool;
