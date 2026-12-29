import { Link } from 'react-router';
import { FormMessage, Loaded } from '../../components/feedback.jsx';
import { Button, Card, Input, PageHeader, Status, Switch } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useSite } from '../../context/SiteContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { api } from '../../lib/api.js';
import { rules } from '../../lib/validate.js';
import { label } from '../../lib/format.js';
import { PasswordForm } from '../app/Account.jsx';

const GROUPS = { website: 'Website', payments: 'Payments', notifications: 'Notifications', contact: 'Contact limits and privacy', qr: 'QR codes and cards' };

const SETTING_RULES = {
  'website.brand_name': rules.min('Brand name', 2),
  'website.support_email': rules.optional(rules.email),
  'website.support_phone': rules.optional((v) => (/^\+?\d[\d\s-]{5,}$/.test(v.trim()) ? null : 'Enter a valid phone number')),
  'contact.max_per_sender_10min': rules.whole('This limit', 1, 20),
  'contact.max_per_qr_hour': rules.whole('This limit', 1, 200),
  'qr.max_regenerations_per_year': rules.whole('This limit', 0, 50),
  'privacy.retention_days': rules.whole('This period', 30, 1095),
};

export function AdminSettings() {
  useTitle('Platform settings');
  const { can } = adminAuth.useAuth();
  const state = useApi(can('settings.write') ? '/admin/settings' : null);
  return (
    <>
      <PageHeader title={can('settings.write') ? 'Platform settings' : 'My account'} />
      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        {can('settings.write') && <Loaded state={state}>{(d) => <SettingsForm settings={d.settings} />}</Loaded>}
        <div className="space-y-6">
          {state.data && <Card><h2 className="mb-1 text-xl">Connections</h2><p className="mb-3 text-sm text-muted">Keys are kept on the server, in its .env file. They are never shown here.</p><ul className="divide-y divide-line">{[['Razorpay', state.data.integrations.razorpay, state.data.integrations.razorpay && `${label(state.data.integrations.razorpayMode)} mode`], ['Razorpay webhook', state.data.integrations.razorpayWebhook], ['Email', state.data.integrations.email], ['SMS', state.data.integrations.sms], ['WhatsApp', state.data.integrations.whatsapp], ['Masked calls', state.data.integrations.maskedCalls], ['Shiprocket', state.data.integrations.shiprocket]].map(([name, on, note]) => <li key={name} className="flex items-center justify-between py-2.5"><span className="font-medium text-navy">{name}</span><Status value={on ? 'active' : 'inactive'}>{on ? note || 'Connected' : 'Not set up'}</Status></li>)}</ul></Card>}
          <Card><h2 className="mb-1 text-xl">Subscription pricing</h2><p className="text-muted">Prices are set on each plan. <Link className="font-semibold text-navy underline underline-offset-4" to="/admin/subscriptions?tab=plans">Edit plans</Link></p></Card>
          <Profile />
          <Card><h2 className="mb-4 text-xl">Password</h2><PasswordForm url="/admin/auth/change-password" /></Card>
        </div>
      </div>
    </>
  );
}

function Profile() {
  const { account, setAccount } = adminAuth.useAuth();
  const toast = useToast();
  const form = useForm({ full_name: account.full_name }, { rules: { full_name: rules.name('Full name') }, submit: async (v) => { setAccount((await api.patch('/admin/auth/me', v)).admin); toast('Profile saved'); } });
  return <Card><h2 className="mb-1 text-xl">Admin profile</h2><p className="mb-4 text-muted">{account.email}, {label(account.role).toLowerCase()}</p><form onSubmit={form.onSubmit} noValidate className="space-y-4"><FormMessage>{form.message}</FormMessage><Input label="Full name" {...form.field('full_name')} /><Button type="submit" busy={form.busy}>Save profile</Button></form></Card>;
}

function SettingsForm({ settings }) {
  const toast = useToast();
  const site = useSite();
  const initial = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const form = useForm(initial, { rules: SETTING_RULES, submit: async (v) => { await api.put('/admin/settings', Object.fromEntries(settings.map((s) => [s.key, s.type === 'number' ? Number(v[s.key]) : v[s.key]]))); toast('Settings saved'); site.reload(); } });
  return (
    <form onSubmit={form.onSubmit} noValidate className="space-y-6">
      {Object.entries(GROUPS).map(([group, title]) => <Card key={group}><h2 className="mb-4 text-xl">{title}</h2><div className="space-y-4">{settings.filter((s) => s.group === group).map((s) => (s.type === 'boolean' ? <Switch key={s.key} label={s.label} checked={form.values[s.key]} onChange={(x) => form.set(s.key, x)} /> : <Input key={s.key} label={s.label} type={s.type === 'number' ? 'number' : 'text'} {...form.field(s.key)} />))}</div></Card>)}
      <FormMessage>{form.message}</FormMessage><Button type="submit" size="lg" variant="primary" busy={form.busy}>Save settings</Button>
    </form>
  );
}
