import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Logo } from '../../components/brand.jsx';
import { FormMessage } from '../../components/feedback.jsx';
import { OtpForm } from '../../components/OtpForm.jsx';
import { Button, Input } from '../../components/ui.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { api } from '../../lib/api.js';
import { PASSWORD_HINT, rules } from '../../lib/validate.js';

const BASE = '/admin/auth';
const MISMATCH = 'New Password and Confirm Password do not match.';
const link = 'font-semibold text-navy underline underline-offset-4';

/** If an OTP went out less than a minute ago it still works, so that counts as sent too. */
const requestOtp = async (email) => {
  try {
    return await api.post(`${BASE}/forgot-password`, { email });
  } catch (error) {
    if (error.code !== 'OTP_COOLDOWN') throw error;
    return { message: 'An OTP was already sent. Enter it below, or request a new one when the countdown ends.', resend_after: error.retryAfter };
  }
};

/** The same card as the staff login. */
const Card = ({ title, children }) => (
  <main className="grid min-h-dvh place-items-center bg-navy px-4 py-10">
    <div className="w-full max-w-md">
      <div className="on-dark mb-6"><Logo dark /></div>
      <div className="overflow-hidden rounded-card bg-white">
        <div className="kerb h-2" />
        <div className="space-y-5 p-6 sm:p-8"><h1 className="text-3xl">{title}</h1>{children}</div>
      </div>
    </div>
  </main>
);

export function AdminForgotPassword() {
  useTitle('Reset staff password');
  const [sent, setSent] = useState(null);
  const [token, setToken] = useState(null);
  const form = useForm({ email: '' }, { rules: { email: rules.email }, submit: async (v) => setSent(await requestOtp(v.email)) });
  const { email } = form.values;
  if (token) return <NewPassword token={token} onRestart={() => { setToken(null); setSent(null); }} />;
  if (sent) {
    return (
      <Card title="Enter the OTP">
        <OtpForm email={email} sent={sent} onBack={() => setSent(null)} backLabel="Change email"
          onVerify={async (otp) => setToken((await api.post(`${BASE}/forgot-password/verify-otp`, { email, otp })).reset_token)}
          onResend={() => api.post(`${BASE}/forgot-password/resend-otp`, { email })} />
      </Card>
    );
  }
  return (
    <Card title="Reset your password">
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <p className="text-muted">Enter the email address of your staff account.</p>
        <FormMessage>{form.message}</FormMessage>
        <Input label="Email" type="email" autoComplete="username" {...form.field('email')} />
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Send OTP</Button>
        <p className="text-center"><Link className={link} to="/admin/login">Back to login</Link></p>
      </form>
    </Card>
  );
}

/** The last step, shown only after a correct OTP. */
function NewPassword({ token, onRestart }) {
  const navigate = useNavigate();
  const toast = useToast();
  const form = useForm({ password: '', confirm_password: '' }, {
    rules: { password: rules.password, confirm_password: rules.confirm('password', MISMATCH) },
    submit: async (v) => {
      const { message } = await api.post(`${BASE}/reset-password`, { ...v, token });
      toast(message);
      navigate('/admin/login');
    },
  });
  return (
    <Card title="Choose a new password">
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <FormMessage>{form.message}</FormMessage>
        <Input label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} {...form.field('password')} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" {...form.field('confirm_password')} />
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Change password</Button>
        <p className="text-center"><button type="button" className={link} onClick={onRestart}>Request a new OTP</button></p>
      </form>
    </Card>
  );
}
