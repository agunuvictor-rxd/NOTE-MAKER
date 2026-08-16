export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://notescan:notescanpassword@localhost:5433/notescan_db_test?schema=public";

export const ADMIN_DATABASE_URL =
  process.env.ADMIN_DATABASE_URL ??
  "postgresql://notescan:notescanpassword@localhost:5433/notescan_db?schema=public";

export const TEST_FLUTTERWAVE_SECRET_HASH = "test-flutterwave-secret-hash";
export const TEST_FLUTTERWAVE_SECRET_KEY = "test-flutterwave-secret-key";
