import { Bell, CarFront, MailWarning, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { Button, Card, PageHeader, Plate, Status } from '../../components/ui.jsx';
import { userAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { ago, date, daysLeft, plural, rupees } from '../../lib/format.js';

const more = 'text-sm font-semibold text-navy underline underline-offset-4';

export function Overview() {
  useTitle('Dashboard');
  const { account } = userAuth.useAuth();
  const state = useApi('/dashboard', { every: 30_000 });
  const { run, busy } = useAction();
  return (
    <>
      <PageHeader title={`Hello, ${account.full_name.split(' ')[0]}`}><Button variant="primary" icon={Plus} to="/app/vehicles?add=1">Add vehicle</Button></PageHeader>
      {!account.email_verified_at && (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-warn-bg px-4 py-3 text-warn">
          <MailWarning className="size-5" /><p className="grow">Confirm {account.email} to be sure alerts reach you.</p>
          <Button size="sm" variant="outline" busy={busy === 'verify'} onClick={() => run('verify', () => api.post('/auth/resend-verification'), 'Confirmation link sent')}>Send the link again</Button>
        </div>
      )}
      <Loaded state={state}>
        {(d) => (d.counts.vehicles === 0 ? (
          <Empty icon={CarFront} title="Add your first vehicle" action={<Button variant="primary" icon={Plus} to="/app/vehicles?add=1">Add vehicle</Button>}>Once it is added, subscribe to get its QR code and printed card.</Empty>
        ) : (
          <div className="space-y-6">
            {d.open_requests.map((r) => (
              <Link key={r.id} to={`/app/requests?open=${r.id}`} className="on-dark block overflow-hidden rounded-card bg-navy text-white">
                <div className="kerb h-2" />
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5"><Plate value={r.registration_number} /><div className="min-w-0 grow basis-60"><p className="text-lg font-semibold break-words">{r.message}</p><p className="text-sm text-mist">{r.scanner_name ? `${r.scanner_name}, ` : ''}{ago(r.created_at)}</p></div><span className="rounded-xl bg-lime px-4 py-2 font-semibold text-navy">Reply</span></div>
              </Link>
            ))}
            <Card className="!p-0">
              <dl className="grid grid-cols-3 divide-x divide-line">
                {[['Vehicles', d.counts.vehicles, '/app/vehicles'], ['Active QR codes', d.counts.active_qr, '/app/qr-codes'], ['Inactive QR codes', d.counts.inactive_qr, '/app/qr-codes']].map(([text, value, to]) => (
                  <Link key={text} to={to} className="p-4 hover:bg-paper sm:p-6"><dt className="text-sm text-muted sm:text-base">{text}</dt><dd className="mt-1 font-display text-4xl font-bold text-navy">{value}</dd></Link>
                ))}
              </dl>
            </Card>
            {d.counts.without_qr > 0 && <p className="rounded-xl bg-white px-4 py-3 ring-1 ring-line">{plural(d.counts.without_qr, 'vehicle')} without a QR code. <Link to="/app/vehicles" className={more}>Subscribe to activate</Link></p>}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card><div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl">Subscription expiry</h2><Link to="/app/subscriptions" className={more}>All subscriptions</Link></div>
                {d.expiring.length ? <ul className="divide-y divide-line">{d.expiring.map((s) => { const left = daysLeft(s.expires_at); return <li key={s.id} className="flex items-center justify-between gap-3 py-3"><Plate size="sm" value={s.registration_number} /><span className="text-right"><span className="flex items-center justify-end gap-2 font-medium text-navy"><Status value={left <= 0 ? 'expired' : s.status} />{date(s.expires_at)}</span><span className={`text-sm ${left <= 30 ? 'font-semibold text-bad' : 'text-muted'}`}>{left <= 0 ? 'Ended' : `${plural(left, 'day')} left`}</span></span></li>; })}</ul> : <p className="text-muted">No subscriptions yet.</p>}
              </Card>
              <Card><div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl">Recent payments</h2><Link to="/app/payments" className={more}>All payments</Link></div>
                {d.payments.length ? <ul className="divide-y divide-line">{d.payments.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 py-3"><span><span className="block font-medium text-navy">{rupees(p.amount_paise)}</span><span className="text-sm text-muted">{date(p.created_at)}</span></span><Status value={p.status} /></li>)}</ul> : <p className="text-muted">No payments yet.</p>}
              </Card>
            </div>
            <Card><div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl">Recent notifications</h2><Link to="/app/scans" className={more}>All notifications</Link></div>
              {d.notifications.length ? <ul className="divide-y divide-line">{d.notifications.map((n) => <li key={n.id} className="py-3"><Link to={n.link ?? '/app/scans'} className="flex gap-3 hover:text-navy"><Bell className={`mt-0.5 size-5 shrink-0 ${n.read_at ? 'text-mist' : 'text-navy'}`} /><span className="min-w-0 grow"><span className="block font-medium text-navy">{n.title}</span><span className="block truncate text-sm text-muted">{n.body}</span></span><span className="shrink-0 text-sm text-muted">{ago(n.created_at)}</span></Link></li>)}</ul> : <p className="text-muted">Nothing yet. Scans and messages will appear here.</p>}
            </Card>
          </div>
        ))}
      </Loaded>
    </>
  );
}
