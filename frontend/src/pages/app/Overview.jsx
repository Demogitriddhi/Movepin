import { CarFront, MailWarning, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { Loaded } from '../../components/feedback.jsx';
import { Panel, PanelHead, Top } from '../../components/dash.jsx';
import { Button, Plate, Status } from '../../components/ui.jsx';
import { userAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { ago, date, daysLeft, number, plate, plural, rupees } from '../../lib/format.js';

export function Overview() {
  useTitle('Dashboard');
  const { account } = userAuth.useAuth();
  const state = useApi('/dashboard', { every: 30_000 });
  const { run, busy } = useAction();
  return (
    <div data-full className="flex flex-col lg:min-h-[calc(100dvh-5.5rem)]">
      <Top title={`Hello, ${account.full_name.split(' ')[0]}`}><Button variant="primary" icon={Plus} to="/dashboard/vehicles?add=1">Add vehicle</Button></Top>
      {!account.email_verified_at && (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-warn-bg px-5 py-3 text-warn">
          <MailWarning className="size-5" /><p className="grow">Confirm {account.email} to be sure alerts reach you.</p>
          <Button size="sm" variant="outline" busy={busy === 'verify'} onClick={() => run('verify', () => api.post('/auth/resend-verification'), 'Confirmation link sent')}>Send the link again</Button>
        </div>
      )}
      <Loaded state={state}>
        {(d) => (d.counts.vehicles === 0 ? (
          <Panel className="grid grow items-center gap-8 lg:grid-cols-2 lg:gap-14 lg:!p-12">
            <div aria-hidden="true" className="bay grid h-52 place-items-center rounded-2xl text-muted lg:h-full lg:min-h-80"><CarFront className="size-24" strokeWidth={1} /></div>
            <div><h2 className="text-3xl sm:text-4xl">Add your first vehicle</h2>
              <ol className="mt-6 mb-8 space-y-4">{['Add the vehicle and its registration number.', 'Subscribe to get its QR code.', 'We courier the printed card to your address.'].map((text, n) => <li key={text} className="flex items-center gap-3.5"><span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-accent font-display font-bold text-on-accent">{n + 1}</span>{text}</li>)}</ol>
              <Button size="lg" variant="primary" icon={Plus} to="/dashboard/vehicles?add=1">Add vehicle</Button></div>
          </Panel>
        ) : (
          <div className="flex grow flex-col gap-5">
            {d.open_requests.map((r) => (
              <Link key={r.id} to={`/dashboard/requests?open=${r.id}`} className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-3xl bg-tint p-5 text-navy ring-1 ring-accent transition-colors hover:bg-line sm:px-7">
                <Plate value={r.registration_number} /><div className="min-w-0 grow basis-60"><p className="text-lg font-semibold break-words">{r.message}</p><p className="text-sm text-muted">{r.scanner_name ? `${r.scanner_name}, ` : ''}{ago(r.created_at)}</p></div><span className="rounded-xl bg-accent px-4 py-2 font-semibold text-on-accent">Reply</span>
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-[1.3fr_1fr_1fr]">
              {[['Vehicles', d.counts.vehicles, '/dashboard/vehicles', 'max-lg:col-span-2 bg-accent !text-on-accent hover:bg-accent-deep'], ['Active QR codes', d.counts.active_qr, '/dashboard/qr-codes', 'bg-white hover:bg-line/50'], ['Inactive QR codes', d.counts.inactive_qr, '/dashboard/qr-codes', 'bg-white hover:bg-line/50']].map(([text, value, to, look]) => (
                <Link key={text} to={to} className={`flex flex-col-reverse justify-end rounded-3xl p-5 text-navy transition-colors sm:p-7 ${look}`}><span className="mt-1 font-medium">{text}</span><span className="font-display text-5xl leading-none font-bold">{value}</span></Link>
              ))}
            </div>
            {d.counts.without_qr > 0 && <p className="rounded-2xl bg-white px-5 py-3.5 sm:px-7">{plural(d.counts.without_qr, 'vehicle')} without a QR code. <Link to="/dashboard/vehicles" className="font-semibold text-navy underline underline-offset-4">Subscribe to activate</Link></p>}
            <Panel><PanelHead title="Latest alerts" to="/dashboard/scans" more="All alerts" />
              {d.notifications.length ? <ul className="-mx-3">{d.notifications.map((n) => <li key={n.id}><Link to={n.link ?? '/dashboard/scans'} className="flex gap-3.5 rounded-2xl px-3 py-3 hover:bg-paper"><span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${n.read_at ? 'bg-line' : 'bg-accent-deep'}`} /><span className="min-w-0 grow"><span className="block font-semibold text-navy">{n.title}{!n.read_at && <span className="sr-only"> (new)</span>}</span><span className="block truncate text-sm text-muted">{n.body}</span></span><span className="shrink-0 text-sm text-muted">{ago(n.created_at)}</span></Link></li>)}</ul> : <p className="text-muted">Nothing yet. Scans and messages will appear here.</p>}
            </Panel>
            <PlanTicket expiring={d.expiring} payments={d.payments} />
          </div>
        ))}
      </Loaded>
    </div>
  );
}

const ticketLink = 'text-sm font-semibold underline underline-offset-4';
/** One ticket: the time left on each vehicle is the stub, the payments behind it are the receipt. */
function PlanTicket({ expiring, payments }) {
  return (
    <section aria-label="Time left and recent payments" className="grid overflow-hidden rounded-3xl bg-white lg:grid-cols-[2fr_3fr]">
      <div className="bg-tint p-5 pb-8 sm:p-7 sm:pb-9 lg:pr-10 lg:pb-7">
        <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-xl text-navy">Time left</h2><Link to="/dashboard/subscriptions" className={ticketLink}>All subscriptions</Link></div>
        {expiring.length ? <ul className="space-y-5">{expiring.map((s) => {
          const left = daysLeft(s.expires_at);
          const over = left <= 0 || s.status === 'expired';
          return (
            <li key={s.id} className="flex items-center justify-between gap-4">
              <div><Plate size="sm" value={s.registration_number} /><p className="mt-1 text-sm text-muted">{over ? 'Ended' : 'Until'} {date(s.expires_at)}</p></div>
              {over ? <Button size="sm" variant="outline" to={`/dashboard/vehicles/${s.vehicle_id}`}>Renew</Button>
                : <p className="text-right leading-none"><span className="font-display text-4xl font-bold text-strong">{number(left)}</span> <span className="text-sm text-muted">{left === 1 ? 'day' : 'days'}</span></p>}
            </li>
          );
        })}</ul> : <p className="text-muted">No subscriptions yet.</p>}
      </div>
      <div className="relative border-t-2 border-dashed border-mist p-5 pt-8 sm:p-7 sm:pt-9 lg:border-t-0 lg:border-l-2 lg:pt-7 lg:pl-10">
        <span aria-hidden="true" className="absolute -top-px left-0 size-6 -translate-1/2 rounded-full bg-paper lg:top-0 lg:-left-px" />
        <span aria-hidden="true" className="absolute -top-px right-0 size-6 translate-x-1/2 -translate-y-1/2 rounded-full bg-paper lg:top-auto lg:right-auto lg:bottom-0 lg:-left-px lg:-translate-x-1/2 lg:translate-y-1/2" />
        <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-xl">Recent payments</h2><Link to="/dashboard/payments" className={`${ticketLink} text-navy`}>All payments</Link></div>
        {payments.length ? <ul className="space-y-4">{payments.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <div><p className="font-semibold text-navy">{plate(p.registration_number)}</p><p className="text-sm text-muted">{date(p.paid_at ?? p.created_at)}</p></div>
            <span aria-hidden="true" className="min-w-3 grow border-b-2 border-dotted border-line" />
            <div className="flex items-center gap-3 max-sm:flex-col max-sm:items-end max-sm:gap-1"><span className="font-display text-xl leading-none font-bold text-navy">{rupees(p.amount_paise)}</span><span className="flex justify-end sm:w-32"><Status value={p.status} /></span></div>
          </li>
        ))}</ul> : <p className="text-muted">No payments yet.</p>}
      </div>
    </section>
  );
}
