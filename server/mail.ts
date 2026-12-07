import nodemailer, { type Transporter } from 'nodemailer';

let transporter: Transporter | null = null;
let testAccount = false;
let jsonFallback = false;

async function getTransporter(): Promise<Transporter> {
  if (transporter) return transporter;
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    return transporter;
  }
  try {
    const account = await nodemailer.createTestAccount();
    testAccount = true;
    transporter = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
  } catch (error) {
    console.warn('Ethereal unavailable; using a local JSON mail transport for the demo.', error);
    jsonFallback = true;
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

export function sixDigitCode(): string {
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
}

export async function sendVerificationEmail(to: string, code: string): Promise<{ previewUrl?: string; demo: boolean }> {
  const transport = await getTransporter();
  const info = await transport.sendMail({
    from: '"IELTS Prep BD" <no-reply@ielts.bd>',
    to,
    subject: `${code} is your IELTS Prep BD verification code`,
    text: `Your IELTS Prep BD verification code is ${code}. It expires in 10 minutes.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:32px;background:#FFFCF6;color:#1C1B18;border:1px solid #DED4C4;border-radius:16px">
        <p style="letter-spacing:2px;font-size:11px;color:#6B6459;text-transform:uppercase">IELTS Prep BD</p>
        <h1 style="font-size:24px;margin:12px 0">Verify your email</h1>
        <p style="line-height:1.6">Enter this code in the app. It expires in 10 minutes.</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:bold;background:#FFE7B3;padding:16px 20px;border-radius:12px;display:inline-block">${code}</p>
        <p style="color:#6B6459;font-size:13px;margin-top:24px">If you did not request this, you can ignore the email.</p>
      </div>`,
  });
  const preview = testAccount ? nodemailer.getTestMessageUrl(info) : false;
  return {
    previewUrl: typeof preview === 'string' ? preview : undefined,
    demo: testAccount || jsonFallback,
  };
}

export async function sendVerificationSms(to: string, code: string): Promise<{ sent: boolean; demo: boolean }> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (sid && token && from) {
    const body = new URLSearchParams({ To: to, From: from, Body: `IELTS Prep BD code: ${code}. Expires in 10 minutes.` });
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    if (!response.ok) throw new Error('SMS_DELIVERY_FAILED');
    return { sent: true, demo: false };
  }
  console.log(`[demo-sms] ${to}: ${code}`);
  return { sent: true, demo: true };
}
