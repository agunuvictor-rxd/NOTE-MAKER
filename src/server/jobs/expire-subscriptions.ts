import { PgBoss } from "pg-boss";
import { expireSubscriptions } from "@/server/billing";

export const JOB_NAME = "expire-subscriptions";

const SCHEDULE_CRON = "5 * * * *";

/**
 * Downgrades every paid plan whose billing period has ended to FREE (a
 * cancelled subscription keeps working until its expiry date and no further
 * than that). Runs once at worker registration to backfill missed expirations,
 * then on a Cron schedule so expirations are honoured even for users who stop
 * visiting the app.
 */
export async function registerExpireSubscriptionsWorker(
  boss: PgBoss
): Promise<void> {
  await boss.createQueue(JOB_NAME);
  await boss.schedule(JOB_NAME, SCHEDULE_CRON);

  await boss.work(JOB_NAME, async () => {
    try {
      const expired = await expireSubscriptions();
      if (expired > 0) {
        console.log(
          `Expire-subscriptions: downgraded ${expired} paid plan(s) that reached the end of their billing period`
        );
      }
    } catch (err) {
      console.error("Expire-subscriptions job failed", err);
      throw err;
    }
  });

  await expireSubscriptions();
}