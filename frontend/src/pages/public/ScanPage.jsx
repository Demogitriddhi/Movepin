import { CircleOff, LockKeyhole, MessageSquare, Phone, QrCode } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Logo } from '../../components/brand.jsx';
import { FormMessage, LoadError, PageLoader } from '../../components/feedback.jsx';
import { Button, Input, Plate, Status, Textarea } from '../../components/ui.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { api } from '../../lib/api.js';
import { label } from '../../lib/format.js';
import { rules } from '../../lib/validate.js';

const REASONS = [
  ['Blocking my space', 'Your vehicle is blocking my parking space. Please move it.'],
  ['Blocking the gate', 'Your vehicle is blocking the gate. Please move it.'],
  ['Cannot get out', 'I cannot get my vehicle out because of yours. Please move it.'],
];
const NOTICES = [
  ['Lights are on', 'Your vehicle lights are on.'],
  ['Window is open', 'A window of your vehicle is open.'],
  ['Alarm is ringing', 'Your vehicle alarm is ringing.'],
  ['Being towed', 'Your vehicle is about to be towed.'],
];

export const ScanShell = ({ children }) => (
  <div className="flex min-h-dvh flex-col bg-white">
    <header className="on-dark bg-navy"><div className="mx-auto max-w-md px-5 py-3.5"><Logo dark /></div><div className="kerb h-1.5" /></header>
    <main className="mx-auto w-full max-w-md grow px-5 pt-6 pb-10">{children}</main>
  </div>
);

export function ScanPage() {
  const { token } = useParams();
  const page = useApi(`/public/qr/${token}`);
  const [mode, setMode] = useState('move');
  useTitle('Contact the vehicle owner');

  if (!page.data && page.loading) return <ScanShell><PageLoader /></ScanShell>;
  if (!page.data) {
    if (![403, 404, 410].includes(page.error.status)) return <ScanShell><LoadError error={page.error} onRetry={page.reload} /></ScanShell>;
    if (page.error.code === 'SUBSCRIPTION_INACTIVE') return <ScanShell><div className="py-14 text-center"><LockKeyhole className="mx-auto size-10 text-muted" strokeWidth={1.5} /><p className="mt-4"><Status value="pending">Subscription required</Status></p><h1 className="mt-3 text-3xl">Contact details are locked</h1><p className="mt-2 text-muted">{page.error.message}</p></div></ScanShell>;
    const off = page.error.status === 410;
    const Icon = off ? CircleOff : QrCode;
    return <ScanShell><div className="py-14 text-center"><Icon className="mx-auto size-10 text-muted" strokeWidth={1.5} /><h1 className="mt-4 text-3xl">{off ? 'This QR code is not active' : 'We do not recognise this QR code'}</h1><p className="mt-2 text-muted">{off ? 'The owner cannot be contacted through it right now.' : 'Try scanning the card again.'}</p></div></ScanShell>;
  }

  const { vehicle, owner_name: owner, call } = page.data;
  return (
    <ScanShell>
      <h1 className="sr-only">Vehicle {vehicle.registration_number}</h1>
      <Plate value={vehicle.registration_number} size="lg" />
      <p className="mt-3 text-xl font-semibold text-navy">{vehicle.colour} {vehicle.brand} {vehicle.model}</p>
      <p className="text-muted">{label(vehicle.type)}{owner && <> · Owner: {owner}</>}</p>

      <div role="tablist" aria-label="How to contact the owner" className="mt-6 grid gap-1 rounded-xl bg-paper p-1" style={{ gridTemplateColumns: `repeat(${call === 'off' ? 2 : 3}, 1fr)` }}>
        {[['move', 'Ask to move'], ['notify', 'Notify owner'], ...(call === 'off' ? [] : [['call', 'Call owner']])].map(([key, text]) => (
          <button key={key} role="tab" aria-selected={mode === key} onClick={() => setMode(key)} className={`min-h-11 rounded-lg px-1 font-semibold transition-colors ${mode === key ? 'bg-navy text-white' : 'text-navy hover:bg-white'}`}>{text}</button>
        ))}
      </div>
      <div className="mt-5" role="tabpanel">
        {mode === 'call' ? <CallForm token={token} page={page.data} /> : <MessageForm key={mode} token={token} page={page.data} moving={mode === 'move'} />}
      </div>
    </ScanShell>
  );
}

/** Hidden from people; bots that fill every field give themselves away. */
const Trap = ({ form }) => <div aria-hidden="true" className="absolute -left-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" name="website" value={form.values.website} onChange={(e) => form.set('website', e.target.value)} /></label></div>;

function MessageForm({ token, page, moving }) {
  const navigate = useNavigate();
  const options = moving ? REASONS : NOTICES;
  const form = useForm({ message: moving ? REASONS[0][1] : '', name: '', phone: '', website: '' }, {
    rules: { message: rules.min('Message', 5), name: rules.optional(rules.name('Name')), phone: rules.optionalMobile },
    submit: async (v) => {
      const sent = await api.post(`/public/qr/${token}/requests`, { ...v, request_type: moving ? 'move_vehicle' : 'message', form_token: page.form_token });
      navigate(`/r/${sent.status_token}`, { state: { back: `/s/${token}` } });
    },
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="relative space-y-5">
      <div className="flex flex-wrap gap-2">
        {options.map(([short, text]) => <button key={short} type="button" aria-pressed={form.values.message === text} onClick={() => form.set('message', text)} className={`min-h-10 rounded-full border px-4 font-medium transition-colors ${form.values.message === text ? 'border-navy bg-navy text-white' : 'border-line hover:border-navy'}`}>{short}</button>)}
      </div>
      <Textarea label="Message" maxLength={500} {...form.field('message')} />
      <details open={Boolean(form.errors.name || form.errors.phone) || undefined} className="rounded-xl border border-line px-4 py-3">
        <summary className="font-semibold text-navy">Add your name or mobile (optional)</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Input label="Your name" maxLength={60} autoComplete="name" {...form.field('name')} />
        <Input label="Your mobile" type="tel" inputMode="numeric" autoComplete="tel-national" {...form.field('phone')} />
        </div>
        <p className="mt-3 text-sm text-muted">The owner will see what you add, and can call you back.</p>
      </details>
      <Trap form={form} />
      <FormMessage>{form.message}</FormMessage>
      <Button type="submit" size="lg" variant="primary" icon={MessageSquare} busy={form.busy} className="w-full">{moving ? 'Ask to move' : 'Notify owner'}</Button>
    </form>
  );
}

function CallForm({ token, page }) {
  const navigate = useNavigate();
  const direct = page.call === 'direct';
  const [tel, setTel] = useState(null);
  const form = useForm({ phone: '', name: '', website: '' }, {
    rules: direct ? {} : { phone: rules.mobile, name: rules.optional(rules.name('Name')) },
    submit: async (v) => {
      const result = await api.post(`/public/qr/${token}/call`, { ...v, form_token: page.form_token });
      if (result.mode === 'direct') { setTel(result.tel); window.location.href = `tel:${result.tel}`; } else navigate(`/r/${result.status_token}`, { state: { back: `/s/${token}`, call: result.mode } });
    },
  });
  if (tel) return <div className="space-y-3"><p>Your phone should be opening the call. If not, tap the number.</p><Button size="lg" variant="primary" icon={Phone} href={`tel:${tel}`} className="w-full">{tel}</Button></div>;
  return (
    <form onSubmit={form.onSubmit} noValidate className="relative space-y-5">
      <p>{direct ? 'This owner accepts direct calls.' : page.call === 'masked' ? 'We ring you first, then connect the owner. Neither of you sees the other’s number.' : 'Leave your number and we will ask the owner to call you now. Their number stays private.'}</p>
      {!direct && <><Input label="Your mobile number" type="tel" inputMode="numeric" autoComplete="tel-national" {...form.field('phone')} /><Input label="Your name" optional maxLength={60} autoComplete="name" {...form.field('name')} /></>}
      <Trap form={form} />
      <FormMessage>{form.message}</FormMessage>
      <Button type="submit" size="lg" variant="primary" icon={Phone} busy={form.busy} className="w-full">{direct ? 'Call owner' : page.call === 'masked' ? 'Connect the call' : 'Ask owner to call me'}</Button>
    </form>
  );
}
