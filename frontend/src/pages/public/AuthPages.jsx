import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AddressFields, ContactFields } from '../../components/AddressFields.jsx';
import { FormMessage, Notice, PageLoader } from '../../components/feedback.jsx';
import { Button, Input } from '../../components/ui.jsx';
import { userAuth } from '../../context/AuthContext.jsx';
import { useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { AuthPanel } from '../../layouts/PublicLayout.jsx';
import { api } from '../../lib/api.js';
import { addressRules, PASSWORD_HINT, rules } from '../../lib/validate.js';

const link = 'font-semibold text-navy underline underline-offset-4';

export function Register() {
  useTitle('Create an account');
  const { setAccount } = userAuth.useAuth();
  const form = useForm(
    { full_name: '', email: '', password: '', confirm_password: '', mobile: '', alt_mobile: '', address_line: '', state: '', city: '', pincode: '' },
    { rules: { full_name: rules.name('Full name'), email: rules.email, mobile: rules.mobile, alt_mobile: rules.otherMobile, password: rules.password, confirm_password: rules.confirm('password'), ...addressRules }, submit: async (v) => setAccount((await api.post('/auth/register', v)).user) },
  );
  return (
    <AuthPanel wide title="Create an account" note={<>Already registered? <Link className={link} to="/login">Log in</Link></>}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-8">
        <p className="text-sm text-muted">Fields marked <span className="text-bad">*</span> are required.</p>
        <FormMessage>{form.message}</FormMessage>
        <fieldset className="space-y-5"><legend className="mb-4 font-display text-xl font-bold text-navy">About you</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Full name" autoComplete="name" maxLength={120} {...form.field('full_name')} />
            <Input label="Email" type="email" autoComplete="email" maxLength={190} {...form.field('email')} />
          </div>
          <ContactFields field={form.field} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} {...form.field('password')} />
            <Input label="Confirm password" type="password" autoComplete="new-password" {...form.field('confirm_password')} />
          </div>
        </fieldset>
        <fieldset><legend className="mb-4 font-display text-xl font-bold text-navy">Where to send your card</legend><AddressFields field={form.field} /></fieldset>
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Create account</Button>
      </form>
    </AuthPanel>
  );
}

export function Login() {
  useTitle('Log in');
  const { login } = userAuth.useAuth();
  const form = useForm({ identifier: '', password: '' }, { rules: { identifier: rules.identifier, password: rules.required('Password') }, submit: login });
  return (
    <AuthPanel title="Log in" note={<>New here? <Link className={link} to="/register">Create an account</Link></>}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <FormMessage>{form.message}</FormMessage>
        <Input label="Email or mobile number" autoComplete="username" {...form.field('identifier')} />
        <Input label="Password" type="password" autoComplete="current-password" {...form.field('password')} />
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Log in</Button>
        <p className="text-center"><Link className={link} to="/forgot-password">Forgot your password?</Link></p>
      </form>
    </AuthPanel>
  );
}

export function ForgotPassword() {
  useTitle('Reset your password');
  const [sent, setSent] = useState(null);
  const form = useForm({ email: '' }, { rules: { email: rules.email }, submit: async (v) => setSent((await api.post('/auth/forgot-password', v)).message) });
  return (
    <AuthPanel title="Reset your password" note="Enter the email address you registered with.">
      {sent ? <Notice tone="good">{sent}</Notice> : (
        <form onSubmit={form.onSubmit} noValidate className="space-y-5">
          <FormMessage>{form.message}</FormMessage>
          <Input label="Email" type="email" autoComplete="email" {...form.field('email')} />
          <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Send reset link</Button>
        </form>
      )}
    </AuthPanel>
  );
}

const readToken = () => window.location.hash.slice(1);

export function ResetPassword() {
  useTitle('Choose a new password');
  const [token] = useState(readToken);
  const [done, setDone] = useState(null);
  const form = useForm({ password: '', confirm_password: '' }, { rules: { password: rules.password, confirm_password: rules.confirm('password') }, submit: async (v) => setDone((await api.post('/auth/reset-password', { ...v, token })).message) });
  return (
    <AuthPanel title="Choose a new password">
      {done ? <div className="space-y-5"><Notice tone="good">{done}</Notice><Button className="w-full" to="/login">Log in</Button></div> : (
        <form onSubmit={form.onSubmit} noValidate className="space-y-5">
          <FormMessage>{form.message}</FormMessage>
          <Input label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} {...form.field('password')} />
          <Input label="Confirm new password" type="password" autoComplete="new-password" {...form.field('confirm_password')} />
          <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Save password</Button>
          <p className="text-center"><Link className={link} to="/forgot-password">Request a new link</Link></p>
        </form>
      )}
    </AuthPanel>
  );
}

export function VerifyEmail() {
  useTitle('Confirm your email');
  const { account, setAccount } = userAuth.useAuth();
  const [result, setResult] = useState(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.post('/auth/verify-email', { token: readToken() }).then((r) => {
      setResult({ ok: true, message: r.message });
      setAccount((a) => (a ? { ...a, email_verified_at: new Date().toISOString() } : a));
    }).catch((e) => setResult({ message: e.message }));
  }, [setAccount]);
  if (!result) return <PageLoader />;
  return (
    <AuthPanel title="Confirm your email">
      <div className="space-y-5">{result.ok ? <Notice tone="good">{result.message}</Notice> : <FormMessage>{result.message}</FormMessage>}<Button className="w-full" to={account ? '/app' : '/login'}>{account ? 'Go to dashboard' : 'Log in'}</Button></div>
    </AuthPanel>
  );
}

export function NotFound() {
  useTitle('Page not found');
  return <div className="mx-auto max-w-lg px-6 py-24 text-center"><h1 className="text-4xl">Page not found</h1><p className="mt-2 text-muted">The link may be old, or the address mistyped.</p><Button className="mt-6" to="/">Go to the home page</Button></div>;
}
