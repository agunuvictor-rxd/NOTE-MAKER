import { defineConfig } from "vitest/config";
import path from "node:path";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://notescan:notescanpassword@localhost:5435/notescan_db_test?schema=public";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      FLUTTERWAVE_SECRET_HASH: "test-flutterwave-secret-hash",
      FLUTTERWAVE_SECRET_KEY: "test-flutterwave-secret-key",
      NODE_ENV: "test",
    },
    fileParallelism: false,
    sequence: {
      concurrent: false,
    },
  },
});
