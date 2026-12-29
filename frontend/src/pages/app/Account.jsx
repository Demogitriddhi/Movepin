import { AddressFields, ContactFields } from '../../components/AddressFields.jsx';
import { FormMessage } from '../../components/feedback.jsx';
import { Button, Card, Input, PageHeader, Select, Switch } from '../../components/ui.jsx';
import { userAuth } from '../../context/AuthContext.jsx';
import { useAction, useToast } from '../../context/ToastContext.jsx';
import { useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { api } from '../../lib/api.js';
import { addressRules, PASSWORD_HINT, rules } from '../../lib/validate.js';

const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] ?? '']));

export function Profile() {
  useTitle('My profile');
  const { account, setAccount } = userAuth.useAuth();
  const toast = useToast();
  const form = useForm(pick(account, ['full_name', 'mobile', 'alt_mobile', 'address_line', 'state', 'city', 'pincode']), {
    rules: { full_name: rules.name('Full name'), mobile: rules.mobile, alt_mobile: rules.otherMobile, ...addressRules },
    submit: async (v) => { setAccount((await api.patch('/auth/me', v)).user); toast('Profile saved'); },
  });
  return (
    <>
      <PageHeader title="My profile" />
      <Card className="max-w-3xl"><form onSubmit={form.onSubmit} noValidate className="space-y-6">
        <FormMessage>{form.message}</FormMessage>
        <div className="grid gap-5 sm:grid-cols-2"><Input label="Full name" autoComplete="name" maxLength={120} {...form.field('full_name')} /><Input label="Email" id="email" value={account.email} disabled hint={account.email_verified_at ? 'Confirmed. Contact support to change it.' : 'Not confirmed yet.'} /></div>
        <ContactFields field={form.field} /><AddressFields field={form.field} />
        <Button type="submit" variant="primary" busy={form.busy}>Save profile</Button>
      </form></Card>
    </>
  );
}

export function PasswordForm({ url }) {
  const toast = useToast();
  const form = useForm({ current_password: '', new_password: '', confirm_password: '' }, {
    rules: { current_password: rules.required('Current password'), new_password: rules.password, confirm_password: rules.confirm('new_password') },
    submit: async (v) => { toast((await api.post(url, v)).message); form.setValues({ current_password: '', new_password: '', confirm_password: '' }); },
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="space-y-5">
      {!Object.keys(form.errors).length && <FormMessage>{form.message}</FormMessage>}
      <Input label="Current password" type="password" autoComplete="current-password" {...form.field('current_password')} />
      <Input label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} {...form.field('new_password')} />
      <Input label="Confirm new password" type="password" autoComplete="new-password" {...form.field('confirm_password')} />
      <Button type="submit" busy={form.busy}>Change password</Button>
    </form>
  );
}

export function Settings() {
  useTitle('Account settings');
  const { account, setAccount } = userAuth.useAuth();
  const toast = useToast();
  const { run, busy } = useAction();
  const form = useForm(pick(account, ['display_name', 'name_visibility', 'call_mode', 'notify_email', 'notify_sms', 'notify_whatsapp']), { rules: { display_name: rules.optional(rules.min('Display name', 2)) }, submit: async (v) => { setAccount((await api.patch('/auth/preferences', v)).user); toast('Settings saved'); } });
  const v = form.values;
  return (
    <>
      <PageHeader title="Account settings" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <form onSubmit={form.onSubmit} noValidate className="space-y-6">
          <Card className="space-y-5"><h2 className="text-xl">What people see when they scan</h2>
            <Select label="Your name" options={[{ value: 'first', label: 'First name only' }, { value: 'full', label: 'Full name' }, { value: 'hidden', label: 'No name' }]} {...form.field('name_visibility')} />
            {v.name_visibility !== 'hidden' && <Input label="Display name" optional maxLength={60} hint="Used instead of your registered name." {...form.field('display_name')} />}
            <Select label="When someone taps Call owner" options={[{ value: 'callback', label: 'Keep my number private' }, { value: 'direct', label: 'Show my number and call me directly' }, { value: 'off', label: 'Do not offer calls' }]} hint={v.call_mode === 'direct' ? 'Anyone who scans your card will be able to see your mobile number.' : undefined} {...form.field('call_mode')} />
          </Card>
          <Card><h2 className="mb-2 text-xl">How we alert you</h2><p className="mb-2 text-muted">Alerts always appear in your dashboard too.</p>
            <Switch label="Email" checked={Boolean(v.notify_email)} onChange={(x) => form.set('notify_email', x)} /><Switch label="SMS" checked={Boolean(v.notify_sms)} onChange={(x) => form.set('notify_sms', x)} /><Switch label="WhatsApp" checked={Boolean(v.notify_whatsapp)} onChange={(x) => form.set('notify_whatsapp', x)} /></Card>
          <FormMessage>{form.message}</FormMessage><Button type="submit" variant="primary" busy={form.busy}>Save settings</Button>
        </form>
        <div className="space-y-6">
          <Card><h2 className="mb-4 text-xl">Password</h2><PasswordForm url="/auth/change-password" /></Card>
          <Card><h2 className="mb-1 text-xl">Signed-in devices</h2><p className="mb-4 text-muted">Lost a phone? Sign out everywhere, including here.</p><Button variant="outline" busy={busy === 'all'} onClick={async () => { if (await run('all', () => api.post('/auth/logout-all').then(() => true))) setAccount(null); }}>Sign out everywhere</Button></Card>
        </div>
      </div>
    </>
  );
}
