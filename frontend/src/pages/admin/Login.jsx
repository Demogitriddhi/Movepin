import { Link } from 'react-router';
import { Logo } from '../../components/brand.jsx';
import { FormMessage } from '../../components/feedback.jsx';
import { Button, Input } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { rules } from '../../lib/validate.js';

export function AdminLogin() {
  useTitle('Staff login');
  const { login } = adminAuth.useAuth();
  const form = useForm({ email: '', password: '' }, { rules: { email: rules.email, password: rules.required('Password') }, submit: login });
  return (
    <main className="grid min-h-dvh place-items-center bg-navy px-4 py-10"><div className="w-full max-w-md"><div className="on-dark mb-6"><Logo dark /></div><div className="overflow-hidden rounded-card bg-white"><div className="kerb h-2" /><form onSubmit={form.onSubmit} noValidate className="space-y-5 p-6 sm:p-8"><h1 className="text-3xl">Staff login</h1><FormMessage>{form.message}</FormMessage><Input label="Email" type="email" autoComplete="username" {...form.field('email')} /><Input label="Password" type="password" autoComplete="current-password" {...form.field('password')} /><Button type="submit" size="lg" variant="primary" className="w-full" busy={form.busy}>Log in</Button><p className="text-center"><Link className="font-semibold text-navy underline underline-offset-4" to="/admin/forgot-password">Forgot your password?</Link></p></form></div></div></main>
  );
}
