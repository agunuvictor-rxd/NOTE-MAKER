import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { ADMIN_DATABASE_URL, TEST_DATABASE_URL } from "./test-env";

export default async function globalSetup(): Promise<void> {
  const admin = new Client({ connectionString: ADMIN_DATABASE_URL });
  await admin.connect();

  const dbName = new URL(TEST_DATABASE_URL).pathname.slice(1);
  const exists = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [dbName]
  );
  if (exists.rowCount === 0) {
    await admin.query(`CREATE DATABASE "${dbName}"`);
  }
  await admin.end();

  const prismaCli = fileURLToPath(
    new URL("../node_modules/prisma/build/index.js", import.meta.url)
  );
  execSync(`node "${prismaCli}" migrate deploy`, {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "inherit",
  });
}
