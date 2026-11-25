import { PgBoss } from "pg-boss";

const globalForBoss = globalThis as unknown as { __pgBoss: PgBoss };

export function getBoss(): PgBoss {
  if (!globalForBoss.__pgBoss) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error("DATABASE_URL is not configured");
    globalForBoss.__pgBoss = new PgBoss(databaseUrl);
  }
  return globalForBoss.__pgBoss;
}

let workersRegistered = false;

export async function ensureWorkers(): Promise<void> {
  if (workersRegistered) return;
  const boss = getBoss();
  await boss.start();
  const { registerTranscribePageWorker } = await import("./transcribe-page");
  await registerTranscribePageWorker(boss);
  const { registerSendVerificationEmailWorker } = await import(
    "./send-verification-email"
  );
  await registerSendVerificationEmailWorker(boss);
  const { registerExpireSubscriptionsWorker } = await import(
    "./expire-subscriptions"
  );
  await registerExpireSubscriptionsWorker(boss);
  workersRegistered = true;
}
