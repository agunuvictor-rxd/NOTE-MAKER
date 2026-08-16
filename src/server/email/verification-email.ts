import { SITE_NAME } from "@/lib/config";

export interface VerificationEmailContent {
  subject: string;
  text: string;
  html: string;
}

export function buildVerificationEmail(
  code: string,
  expiresInMinutes: number
): VerificationEmailContent {
  const subject = `Verify your ${SITE_NAME} email address`;

  const text = [
    `Welcome to ${SITE_NAME}!`,
    "",
    "Use the verification code below to confirm your email address. It expires in",
    `${expiresInMinutes} minute${expiresInMinutes === 1 ? "" : "s"}.`,
    "",
    code,
    "",
    `If you did not create a ${SITE_NAME} account, you can safely ignore this email.`,
  ].join("\n");

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #111827;">Welcome to ${SITE_NAME}</h2>
      <p style="color: #374151;">Use the verification code below to confirm your email address. It expires in ${expiresInMinutes} minute${expiresInMinutes === 1 ? "" : "s"}.</p>
      <p style="font-size: 28px; font-weight: 700; letter-spacing: 4px; color: #661cb0; text-align: center; padding: 16px; border: 1px dashed #d1d5db; border-radius: 8px;">${code}</p>
      <p style="color: #6b7280; font-size: 13px;">If you did not create a ${SITE_NAME} account, you can safely ignore this email.</p>
    </div>
  `;

  return { subject, text, html };
}
