import { env, integrations } from '../config/env.js';
import { basicAuth, requestJson } from '../utils/http.js';

const twilio = (form) =>
  requestJson(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: basicAuth(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN) },
    form,
  }).then((r) => r.sid);

export async function sendSms(mobile, title, body) {
  if (!integrations.sms) throw new Error('SMS provider is not configured.');
  if (env.SMS_PROVIDER === 'twilio') return twilio({ To: `+91${mobile}`, From: env.TWILIO_SMS_FROM, Body: `${title}: ${body}`.slice(0, 480) });
  // MSG91 Flow API: the DLT template must contain ##title## and ##message##.
  const result = await requestJson('https://control.msg91.com/api/v5/flow', {
    method: 'POST',
    headers: { authkey: env.MSG91_AUTH_KEY },
    body: { template_id: env.MSG91_TEMPLATE_ID, recipients: [{ mobiles: `91${mobile}`, title: title.slice(0, 60), message: body.slice(0, 120) }] },
  });
  if (result?.type === 'error') throw new Error(result.message);
  return result?.message ?? null;
}

export async function sendWhatsapp(mobile, title, body) {
  if (!integrations.whatsapp) throw new Error('WhatsApp provider is not configured.');
  if (env.WHATSAPP_PROVIDER === 'twilio') return twilio({ To: `whatsapp:+91${mobile}`, From: `whatsapp:${env.TWILIO_WHATSAPP_FROM}`, Body: `*${title}*\n${body}` });
  const param = (text) => ({ type: 'text', text: text.replace(/\s+/g, ' ').slice(0, 500) });
  const result = await requestJson(`https://graph.facebook.com/v23.0/${env.META_WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.META_WHATSAPP_TOKEN}` },
    body: {
      messaging_product: 'whatsapp',
      to: `91${mobile}`,
      type: 'template',
      template: { name: env.META_WHATSAPP_TEMPLATE, language: { code: env.META_WHATSAPP_LANG }, components: [{ type: 'body', parameters: [param(title), param(body)] }] },
    },
  });
  return result?.messages?.[0]?.id ?? null;
}

/** Rings the scanner, then the owner. Neither side sees the other's number. */
export async function connectMaskedCall(scannerMobile, ownerMobile) {
  if (!integrations.maskedCalls) throw new Error('Masked calling is not configured.');
  const result = await requestJson(`https://${env.EXOTEL_SUBDOMAIN}/v1/Accounts/${env.EXOTEL_SID}/Calls/connect.json`, {
    method: 'POST',
    headers: { Authorization: basicAuth(env.EXOTEL_API_KEY, env.EXOTEL_API_TOKEN) },
    form: { From: `0${scannerMobile}`, To: `0${ownerMobile}`, CallerId: env.EXOTEL_CALLER_ID, TimeLimit: '300' },
  });
  return result?.Call?.Sid ?? null;
}
