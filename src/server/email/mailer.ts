import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
};

function loadSmtpConfig(): SmtpConfig {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.EMAIL_FROM;

  if (!host || !user || !pass || !from) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and EMAIL_FROM in the environment."
    );
  }

  const port = parseInt(process.env.SMTP_PORT ?? "587", 10);
  if (Number.isNaN(port)) {
    throw new Error("SMTP_PORT must be a number when provided.");
  }

  return {
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    user,
    pass,
    from,
  };
}

const globalForMailer = globalThis as unknown as { __smtpTransporter?: Transporter };

function getTransporter(): Transporter {
  if (!globalForMailer.__smtpTransporter) {
    const config = loadSmtpConfig();
    globalForMailer.__smtpTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
    });
  }
  return globalForMailer.__smtpTransporter;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  let transporter: Transporter;
  try {
    transporter = getTransporter();
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        `[dev] SMTP not configured; logging verification email instead of sending.\n` +
          `To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}`
      );
      return;
    }
    throw err;
  }

  const config = loadSmtpConfig();
  await transporter.sendMail({
    from: config.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}
