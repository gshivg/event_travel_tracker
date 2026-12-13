import "server-only";
import nodemailer from "nodemailer";

// Optional e-mail notifications through a Gmail account + App Password (free, ~500 mails/day).
const user = process.env.SMTP_USER;
const pass = process.env.SMTP_PASS;

export const mailEnabled = () => !!(user && pass);

export function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export async function sendMail(to: string | null | undefined, subject: string, text: string, link?: string) {
  if (!to || !mailEnabled() || to.toLowerCase().endsWith("@no-login.invalid")) return;
  try {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT ?? 465),
      secure: true,
      auth: { user, pass },
    });
    const url = link ? `${appUrl()}${link}` : appUrl();
    await transport.sendMail({
      from: process.env.MAIL_FROM ?? user,
      to,
      subject,
      text: `${text}\n\nOpen: ${url}\n\n— Travel desk`,
    });
  } catch (e) {
    console.error("mail failed", e);
  }
}
