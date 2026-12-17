import { Pool, types } from "pg";
import dotenv from "dotenv";

dotenv.config();

// Timestamp columns are "timestamp without time zone" and hold UTC values.
// Read them back as UTC so dates are the same on every machine.
types.setTypeParser(1114, (value: string) => new Date(`${value.replace(" ", "T")}Z`));

// Use DATABASE_URL when it is set, otherwise the individual DB_* variables.
const connection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || "postgres",
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || "invenza_db",
    };

const pool = new Pool({
  ...connection,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on("connect", (client) => {
  // Make NOW() / CURRENT_TIMESTAMP store UTC, matching the parser above.
  client.query("SET TIME ZONE 'UTC'").catch((error: Error) => {
    console.error("Could not set the database time zone:", error.message);
  });

  console.log("PostgreSQL connected successfully!");
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL error:", error);
});

export default pool;