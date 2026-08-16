import { PgBoss, Job } from "pg-boss";
import { prisma } from "@/server/db";
import { sendEmail } from "@/server/email/mailer";
import { buildVerificationEmail } from "@/server/email/verification-email";
import { AUTO_RETRY_MAX, VERIFICATION_CODE_TTL_MS } from "@/lib/config";

export const JOB_NAME = "send-verification-email";

export interface SendVerificationEmailPayload {
  userId: string;
  email: string;
  code: string;
}

export async function sendVerificationEmail(
  userId: string,
  email: string,
  code: string
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.emailVerified) return;
  if (user.email !== email) return;

  const { subject, text, html } = buildVerificationEmail(
    code,
    VERIFICATION_CODE_TTL_MS / 60_000
  );

  await sendEmail({ to: email, subject, text, html });
}

export async function registerSendVerificationEmailWorker(
  boss: PgBoss
): Promise<void> {
  await boss.createQueue(JOB_NAME);
  await boss.work<SendVerificationEmailPayload>(
    JOB_NAME,
    async (jobs: Job<SendVerificationEmailPayload>[]) => {
      const job = jobs[0];
      if (!job) return;
      const { userId, email, code } = job.data;
      await sendVerificationEmail(userId, email, code);
    }
  );
}

export async function enqueueVerificationEmail(
  boss: PgBoss,
  userId: string,
  email: string,
  code: string
): Promise<void> {
  await boss.createQueue(JOB_NAME);
  await boss.send(
    JOB_NAME,
    { userId, email, code },
    { retryLimit: AUTO_RETRY_MAX, retryBackoff: true }
  );
}
