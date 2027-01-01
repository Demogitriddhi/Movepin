import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ContactFields, RegisterAddressFields } from '../../components/AddressFields.jsx';
import { BarrierGate } from '../../components/BarrierGate.jsx';
import { CourierEnvelope } from '../../components/CourierEnvelope.jsx';
import { KeyCutting } from '../../components/KeyCutting.jsx';
import { FormMessage, Notice, PageLoader } from '../../components/feedback.jsx';
import { OtpForm } from '../../components/OtpForm.jsx';
import { Button, Input } from '../../components/ui.jsx';
import { userAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { AuthPanel } from '../../layouts/PublicLayout.jsx';
import { api } from '../../lib/api.js';
import { locationRules, PASSWORD_HINT, rules } from '../../lib/validate.js';

const link = 'font-semibold text-navy underline underline-offset-4';
const MISMATCH = 'Password and Confirm Password do not match.';
const RESET_MISMATCH = 'New Password and Confirm Password do not match.';
// Follows both password fields, so the message goes away as soon as they match.
const confirmError = ({ values, errors }, message) => {
  const { password, confirm_password: confirmed } = values;
  return password && confirmed ? (password === confirmed ? undefined : message) : errors.confirm_password;
};
/** Asks for an OTP. If one went out less than a minute ago it still works, so that counts as sent too. */
const requestOtp = async (url, body) => {
  try {
    return await api.post(url, body);
  } catch (error) {
    if (error.code !== 'OTP_COOLDOWN') throw error;
    return { message: 'An OTP was already sent. Enter it below, or request a new one when the countdown ends.', resend_after: error.retryAfter };
  }
};

/** Heading and envelope on the left, the form on the right. */
const RegisterPage = ({ title, note, values, children }) => (
  <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-4 py-10 sm:px-6 lg:grid-cols-[22rem_1fr] lg:py-16">
    <div className="lg:sticky lg:top-10 lg:self-start">
      <h1 className="text-[clamp(2.6rem,6vw,3.75rem)] leading-none">{title}</h1>
      {note && <p className="mt-4 text-lg text-muted">{note}</p>}
      <CourierEnvelope values={values} className="mt-10 hidden lg:block" />
    </div>
    <div className="min-w-0">{children}</div>
  </div>
);
const SECTION = 'min-w-0 rounded-card border border-line bg-white p-5 sm:p-8';
const LEGEND = 'float-left mb-5 w-full font-display text-2xl font-bold text-navy';

export function Register() {
  useTitle('Create an account');
  const { setAccount } = userAuth.useAuth();
  const toast = useToast();
  const [sent, setSent] = useState(null);
  // Kept after a correct OTP: if creating the account then fails, the person does not need another code.
  const verified = useRef(null);
  const create = async (v) => {
    try {
      const { message, user } = await api.post('/auth/register', { ...v, verification_token: verified.current.token });
      toast(message);
      setAccount(user); // The server has signed the person in, so this page now gives way to the dashboard.
    } catch (error) {
      if (error.code === 'VERIFICATION_EXPIRED') verified.current = null;
      throw error;
    }
  };
  const submit = async (v) => {
    if (verified.current?.email === v.email) return create(v);
    verified.current = null;
    return setSent(await requestOtp('/auth/register/request-otp', v));
  };
  const verify = async (otp) => {
    const { values } = form;
    if (!verified.current) verified.current = { email: values.email, token: (await api.post('/auth/register/verify-otp', { email: values.email, otp })).verification_token };
    await create(values);
  };
  const form = useForm(
    { full_name: '', email: '', password: '', confirm_password: '', mobile: '', alt_mobile: '', address_line: '', state_id: '', city_id: '', pincode: '' },
    { rules: { full_name: rules.name('Full name'), email: rules.email, mobile: rules.mobile, alt_mobile: rules.otherMobile, password: rules.password, confirm_password: rules.confirm('password', MISMATCH), ...locationRules }, submit },
  );
  // Digits only, ten at most. A longer paste (such as one with +91) is refused, because cutting it would leave a wrong number.
  const field = (name) => {
    const props = form.field(name);
    if (name !== 'mobile' && name !== 'alt_mobile') return props;
    return { ...props, onChange: (e) => { const digits = e.target.value.replace(/\D/g, ''); if (digits.length <= 10) form.set(name, digits); } };
  };
  if (sent) {
    return (
      <RegisterPage title="Verify your email" values={form.values}>
        <div className={`${SECTION} max-w-lg`}><OtpForm email={form.values.email} sent={sent} onVerify={verify} onBack={() => setSent(null)} backLabel="Change details"
          onResend={() => { verified.current = null; return api.post('/auth/register/resend-otp', { email: form.values.email }); }} /></div>
      </RegisterPage>
    );
  }
  return (
    <RegisterPage title="Create an account" values={form.values} note={<>Already registered? <Link className={link} to="/login">Log in</Link></>}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <p className="text-sm text-muted">Fields marked <span className="text-bad">*</span> are required.</p>
        <FormMessage>{form.message}</FormMessage>
        <fieldset className={SECTION}><legend className={LEGEND}>About you</legend>
          <div className="clear-both space-y-5">
          <p className="-mt-3 text-muted">Already have an account? <Link className={link} to="/login">Log in</Link></p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Full name" autoComplete="name" maxLength={120} {...form.field('full_name')} />
            <Input label="Email" type="email" autoComplete="email" maxLength={190} {...form.field('email')} />
          </div>
          <ContactFields field={field} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} {...form.field('password')} />
            <Input label="Confirm password" type="password" autoComplete="new-password" {...form.field('confirm_password')} error={confirmError(form, MISMATCH)} />
          </div>
          </div>
        </fieldset>
        <fieldset className={SECTION}><legend className={LEGEND}>Where to send your card</legend>
          <div className="clear-both"><RegisterAddressFields form={form} /></div>
          <CourierEnvelope values={form.values} className="mx-auto mt-9 lg:hidden" />
        </fieldset>
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Create account</Button>
      </form>
    </RegisterPage>
  );
}

export function Login() {
  useTitle('Log in');
  const { login, setAccount } = userAuth.useAuth();
  const [sent, setSent] = useState(null);
  const form = useForm({ identifier: '', password: '' }, {
    rules: { identifier: rules.identifier, password: rules.required('Password') },
    submit: async (v) => { setSent(await login(v)); form.set('password', ''); },
  });
  if (sent) {
    return (
      <AuthPanel title="Verify your login">
        <OtpForm email={sent.email} sent={sent} onBack={() => setSent(null)} backLabel="Back to login"
          onVerify={async (otp) => setAccount((await api.post('/auth/login/verify-otp', { otp })).user)}
          onResend={() => api.post('/auth/login/resend-otp')} />
      </AuthPanel>
    );
  }
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-x-20 gap-y-6 px-4 py-10 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-20">
      <div className="max-lg:mx-auto max-lg:w-full max-lg:max-w-md">
        <h1 className="text-[clamp(2.6rem,6vw,4.25rem)] leading-none">Log in</h1>
        <p className="mt-3 text-lg text-muted">New here? <Link className={link} to="/register">Create an account</Link></p>
        <BarrierGate steps={Number(Boolean(form.values.identifier)) + Number(Boolean(form.values.password))} go={form.busy} className="mt-2 lg:mt-6" />
      </div>
      <form onSubmit={form.onSubmit} noValidate className={`${SECTION} space-y-5 max-lg:mx-auto max-lg:w-full max-lg:max-w-md`}>
        <FormMessage>{form.message}</FormMessage>
        <Input label="Email or mobile number" autoComplete="username" {...form.field('identifier')} />
        <Input label="Password" type="password" autoComplete="current-password" {...form.field('password')} />
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Log in</Button>
        <p className="text-center"><Link className={link} to="/forgot-password">Forgot your password?</Link></p>
      </form>
    </div>
  );
}

/** The three steps of a password reset share one layout; the key is cut a little further at each. */
const ResetPage = ({ title, note, cuts, go, children }) => (
  <div className="mx-auto grid max-w-6xl items-start gap-x-20 gap-y-7 px-4 py-10 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-20">
    <div className="max-lg:mx-auto max-lg:w-full max-lg:max-w-md">
      <h1 className="text-[clamp(2.6rem,6vw,4.25rem)] leading-none">{title}</h1>
      {note && <p className="mt-3 text-lg text-muted">{note}</p>}
      <KeyCutting cuts={cuts} go={go} className="mt-6 lg:mt-12" />
    </div>
    <div className={`${SECTION} max-lg:mx-auto max-lg:w-full max-lg:max-w-md`}>{children}</div>
  </div>
);

export function ForgotPassword() {
  useTitle('Reset your password');
  const [sent, setSent] = useState(null);
  const [token, setToken] = useState(null);
  const form = useForm({ email: '' }, { rules: { email: rules.email }, submit: async (v) => setSent(await requestOtp('/auth/forgot-password', v)) });
  const { email } = form.values;
  if (token) return <NewPassword token={token} onRestart={() => { setToken(null); setSent(null); }} />;
  if (sent) {
    return (
      <ResetPage title="Enter the OTP" cuts={2}>
        <OtpForm email={email} sent={sent} onBack={() => setSent(null)} backLabel="Change email"
          onVerify={async (otp) => setToken((await api.post('/auth/forgot-password/verify-otp', { email, otp })).reset_token)}
          onResend={() => api.post('/auth/forgot-password/resend-otp', { email })} />
      </ResetPage>
    );
  }
  return (
    <ResetPage title="Reset your password" note="Enter the email address you registered with." cuts={email ? 1 : 0}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <FormMessage>{form.message}</FormMessage>
        <Input label="Email" type="email" autoComplete="email" {...form.field('email')} />
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Submit</Button>
      </form>
    </ResetPage>
  );
}

/** The last step of a password reset, shown only after a correct OTP. */
function NewPassword({ token, onRestart }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { setAccount } = userAuth.useAuth();
  const form = useForm({ password: '', confirm_password: '' }, {
    rules: { password: rules.password, confirm_password: rules.confirm('password', RESET_MISMATCH) },
    submit: async (v) => {
      const { message } = await api.post('/auth/reset-password', { ...v, token });
      setAccount(null); // The server has ended every session of this account.
      toast(message);
      navigate('/login');
    },
  });
  const { password, confirm_password: confirmed } = form.values;
  return (
    <ResetPage title="Choose a new password" cuts={3 + Number(Boolean(password)) + Number(Boolean(password) && password === confirmed)} go={form.busy}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <FormMessage>{form.message}</FormMessage>
        <Input label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} {...form.field('password')} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" {...form.field('confirm_password')} error={confirmError(form, RESET_MISMATCH)} />
        <Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Submit</Button>
        <p className="text-center"><button type="button" className={link} onClick={onRestart}>Request a new OTP</button></p>
      </form>
    </ResetPage>
  );
}

const readToken = () => window.location.hash.slice(1);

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
      <div className="space-y-5">{result.ok ? <Notice tone="good">{result.message}</Notice> : <FormMessage>{result.message}</FormMessage>}<Button className="w-full" to={account ? '/dashboard' : '/login'}>{account ? 'Go to dashboard' : 'Log in'}</Button></div>
    </AuthPanel>
  );
}

export function NotFound() {
  useTitle('Page not found');
  return <div className="mx-auto max-w-lg px-6 py-24 text-center"><h1 className="text-4xl">Page not found</h1><p className="mt-2 text-muted">The link may be old, or the address mistyped.</p><Button className="mt-6" to="/">Go to the home page</Button></div>;
}
