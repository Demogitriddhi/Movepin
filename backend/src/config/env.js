import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const envFile = path.join(BACKEND_ROOT, '.env');
if (process.env.NODE_ENV !== 'test' && fs.existsSync(envFile)) process.loadEnvFile(envFile);

const bool = z.string().optional().transform((v) => v === 'true' || v === '1');
const text = z.string().trim().default('');
const hexKey = z.string().regex(/^[0-9a-f]{64}$/i, 'must be 64 hex characters (run `npm run setup`)');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  PUBLIC_APP_URL: z.url().transform((v) => v.replace(/\/+$/, '')),
  CORS_ORIGINS: text,
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_USER: z.string(),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().regex(/^\w+$/),
  DB_POOL_SIZE: z.coerce.number().int().min(2).default(10),
  QR_ENCRYPTION_KEY: hexKey,
  HASH_SECRET: hexKey,
  SESSION_DAYS: z.coerce.number().min(1).default(14),
  ADMIN_SESSION_HOURS: z.coerce.number().min(1).default(12),
  RAZORPAY_KEY_ID: text,
  RAZORPAY_KEY_SECRET: text,
  RAZORPAY_WEBHOOK_SECRET: text,
  RAZORPAY_API_BASE: z.string().default('https://api.razorpay.com/v1'),
  SMTP_HOST: text,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: bool,
  SMTP_USER: text,
  SMTP_PASSWORD: text,
  SMTP_FROM_EMAIL: text,
<<<<<<< Updated upstream
  MAIL_FROM: z.string().default('Movepin <no-reply@example.com>'),
=======
  MAIL_FROM: z.string().default('ParkNudge <refotoback@gmail.com>'),
>>>>>>> Stashed changes
  SMS_PROVIDER: z.enum(['none', 'msg91', 'twilio']).default('none'),
  MSG91_AUTH_KEY: text,
  MSG91_TEMPLATE_ID: text,
  TWILIO_ACCOUNT_SID: text,
  TWILIO_AUTH_TOKEN: text,
  TWILIO_SMS_FROM: text,
  WHATSAPP_PROVIDER: z.enum(['none', 'meta', 'twilio']).default('none'),
  META_WHATSAPP_TOKEN: text,
  META_WHATSAPP_PHONE_ID: text,
  META_WHATSAPP_TEMPLATE: text,
  META_WHATSAPP_LANG: z.string().default('en'),
  TWILIO_WHATSAPP_FROM: text,
  CALL_PROVIDER: z.enum(['none', 'exotel']).default('none'),
  EXOTEL_SID: text,
  EXOTEL_API_KEY: text,
  EXOTEL_API_TOKEN: text,
  EXOTEL_SUBDOMAIN: z.string().default('api.in.exotel.com'),
  EXOTEL_CALLER_ID: text,
  COURIER_PROVIDER: z.enum(['manual', 'shiprocket']).default('manual'),
  SHIPROCKET_EMAIL: text,
  SHIPROCKET_PASSWORD: text,
  SHIPROCKET_PICKUP_LOCATION: z.string().default('Primary'),
  STORAGE_DIR: z.string().default(path.join(BACKEND_ROOT, 'storage')),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

if (isProd) {
  const problems = [];
  if (!env.PUBLIC_APP_URL.startsWith('https://')) problems.push('PUBLIC_APP_URL must use https in production');
  if (env.RAZORPAY_API_BASE !== 'https://api.razorpay.com/v1') problems.push('RAZORPAY_API_BASE cannot be overridden in production');
  if (env.RAZORPAY_KEY_ID && !env.RAZORPAY_WEBHOOK_SECRET) problems.push('RAZORPAY_WEBHOOK_SECRET is required when Razorpay is enabled');
  if (problems.length) {
    problems.forEach((p) => console.error(p));
    process.exit(1);
  }
}

export const allowedOrigins = new Set(
  [env.PUBLIC_APP_URL, ...env.CORS_ORIGINS.split(',')].map((v) => v.trim()).filter(Boolean).map((v) => new URL(v).origin),
);

/** Which integrations have the credentials they need. Used by the admin panel. */
export const integrations = {
  razorpay: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
  razorpayWebhook: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
  razorpayMode: env.RAZORPAY_KEY_ID.startsWith('rzp_live_') ? 'live' : 'test',
  email: Boolean(env.SMTP_HOST),
  sms:
    (env.SMS_PROVIDER === 'msg91' && Boolean(env.MSG91_AUTH_KEY && env.MSG91_TEMPLATE_ID)) ||
    (env.SMS_PROVIDER === 'twilio' && Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_SMS_FROM)),
  whatsapp:
    (env.WHATSAPP_PROVIDER === 'meta' && Boolean(env.META_WHATSAPP_TOKEN && env.META_WHATSAPP_PHONE_ID && env.META_WHATSAPP_TEMPLATE)) ||
    (env.WHATSAPP_PROVIDER === 'twilio' && Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_FROM)),
  maskedCalls: env.CALL_PROVIDER === 'exotel' && Boolean(env.EXOTEL_SID && env.EXOTEL_API_KEY && env.EXOTEL_API_TOKEN && env.EXOTEL_CALLER_ID),
  shiprocket: env.COURIER_PROVIDER === 'shiprocket' && Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD),
};
