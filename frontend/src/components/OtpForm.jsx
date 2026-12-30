import { useEffect, useState } from 'react';
import { useForm } from '../hooks/useForm.js';
import { rules } from '../lib/validate.js';
import { FormMessage, Notice } from './feedback.jsx';
import { Button, Input } from './ui.jsx';

const seconds = (until) => Math.max(0, Math.ceil((until - Date.now()) / 1000));

/** Six-digit code entry with a resend countdown. `sent` is { message, resend_after } from the API. */
export function OtpForm({ email, sent, onVerify, onResend, onBack, backLabel }) {
  const [until, setUntil] = useState(() => Date.now() + sent.resend_after * 1000);
  const [left, setLeft] = useState(() => seconds(until));
  const [notice, setNotice] = useState(sent.message);
  const [resending, setResending] = useState(false);
  const form = useForm({ otp: '' }, { rules: { otp: rules.otp }, submit: async (v) => { setNotice(null); await onVerify(v.otp); } });

  useEffect(() => {
    setLeft(seconds(until));
    const timer = setInterval(() => setLeft(seconds(until)), 500);
    return () => clearInterval(timer);
  }, [until]);

  const resend = async () => {
    setResending(true);
    setNotice(null);
    form.setMessage(null);
    try {
      const next = await onResend();
      form.set('otp', '');
      setNotice(next.message);
      setUntil(Date.now() + next.resend_after * 1000);
    } catch (error) {
      form.setMessage(error.message);
      if (error.retryAfter) setUntil(Date.now() + error.retryAfter * 1000);
    } finally {
      setResending(false);
    }
  };
  return (
    <form onSubmit={form.onSubmit} noValidate className="space-y-5">
      {notice && <div role="status"><Notice tone="good">{notice}</Notice></div>}
      <FormMessage>{form.message}</FormMessage>
      <p className="break-words text-muted">Enter the OTP for <span className="font-semibold text-navy">{email}</span>. It expires in 5 minutes. If you cannot find the email, check your spam folder.</p>
      <Input label="6-digit OTP" inputMode="numeric" autoComplete="one-time-code" autoFocus {...form.field('otp')}
        onChange={(e) => { const digits = e.target.value.replace(/\D/g, ''); if (digits.length <= 6) form.set('otp', digits); }} />
      <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy} disabled={resending}>Verify OTP</Button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack} disabled={form.busy || resending}>{backLabel}</Button>
        <Button variant="outline" onClick={resend} busy={resending} disabled={left > 0 || form.busy}>{left > 0 ? `Resend OTP in ${left}s` : 'Resend OTP'}</Button>
      </div>
    </form>
  );
}
