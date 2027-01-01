import { AddressFields, ContactFields } from '../../components/AddressFields.jsx';
import { CourierEnvelope } from '../../components/CourierEnvelope.jsx';
import { Choices, Panel, Top } from '../../components/dash.jsx';
import { FormMessage } from '../../components/feedback.jsx';
import { Button, Input, Switch } from '../../components/ui.jsx';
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
      <Top title="My profile" />
      <div className="grid items-start gap-8 xl:grid-cols-[1fr_20rem]">
        <form onSubmit={form.onSubmit} noValidate className="space-y-5">
          <FormMessage>{form.message}</FormMessage>
          <Panel className="space-y-5"><h2 className="text-xl">About you</h2>
            <div className="grid gap-5 sm:grid-cols-2"><Input label="Full name" autoComplete="name" maxLength={120} {...form.field('full_name')} /><Input label="Email" id="email" value={account.email} disabled hint={account.email_verified_at ? 'Confirmed. Contact support to change it.' : 'Not confirmed yet.'} /></div>
            <ContactFields field={form.field} />
          </Panel>
          <Panel className="space-y-5"><h2 className="text-xl">Where we send your cards</h2><AddressFields field={form.field} /></Panel>
          <Button type="submit" size="lg" variant="primary" busy={form.busy}>Save profile</Button>
        </form>
        <CourierEnvelope values={{ ...form.values, city_id: form.values.city }} className="hidden xl:sticky xl:top-10 xl:block" />
      </div>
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
      <Top title="Account settings" />
      <div className="grid items-start gap-5 lg:grid-cols-[1.2fr_1fr]">
        <form onSubmit={form.onSubmit} noValidate className="space-y-5">
          <Panel className="space-y-6"><h2 className="text-xl">What people see when they scan</h2>
            <Choices legend="Your name" name="name_visibility" value={v.name_visibility} error={form.errors.name_visibility} onChange={(x) => form.set('name_visibility', x)} options={[{ value: 'first', label: 'First name only' }, { value: 'full', label: 'Full name' }, { value: 'hidden', label: 'No name' }]} />
            {v.name_visibility !== 'hidden' && <Input label="Display name" optional maxLength={60} hint="Used instead of your registered name." {...form.field('display_name')} />}
            <Choices legend="When someone taps Call owner" name="call_mode" value={v.call_mode} error={form.errors.call_mode} onChange={(x) => form.set('call_mode', x)} options={[{ value: 'callback', label: 'Keep my number private' }, { value: 'direct', label: 'Show my number and call me directly', hint: 'Anyone who scans your card will be able to see your mobile number.' }, { value: 'off', label: 'Do not offer calls' }]} />
          </Panel>
          <Panel><h2 className="text-xl">How we alert you</h2><p className="mt-1 mb-3 text-muted">Alerts always appear in your dashboard too.</p>
            <Switch label="Email" checked={Boolean(v.notify_email)} onChange={(x) => form.set('notify_email', x)} /><Switch label="SMS" checked={Boolean(v.notify_sms)} onChange={(x) => form.set('notify_sms', x)} /><Switch label="WhatsApp" checked={Boolean(v.notify_whatsapp)} onChange={(x) => form.set('notify_whatsapp', x)} /></Panel>
          <FormMessage>{form.message}</FormMessage><Button type="submit" size="lg" variant="primary" busy={form.busy}>Save settings</Button>
        </form>
        <div className="space-y-5">
          <Panel><h2 className="mb-4 text-xl">Password</h2><PasswordForm url="/auth/change-password" /></Panel>
          <Panel><h2 className="mb-1 text-xl">Signed-in devices</h2><p className="mb-4 text-muted">Lost a phone? Sign out everywhere, including here.</p><Button variant="outline" busy={busy === 'all'} onClick={async () => { if (await run('all', () => api.post('/auth/logout-all').then(() => true))) setAccount(null); }}>Sign out everywhere</Button></Panel>
        </div>
      </div>
    </>
  );
}
