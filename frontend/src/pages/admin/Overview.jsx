import { CircleAlert, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Loaded } from '../../components/feedback.jsx';
import { Button, Card, PageHeader } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { ago, number, plural, rupees } from '../../lib/format.js';

const SETUP = { plan: ['Create a subscription plan', '/admin/subscriptions?tab=plans'], razorpay: ['Add Razorpay keys on the server'], webhook: ['Add the Razorpay webhook secret on the server'], email: ['Set up SMTP so emails are delivered'], sms_or_whatsapp: ['Connect SMS or WhatsApp for urgent alerts'] };
export const activityText = (a) => a.action.replace('.', ': ').replaceAll('_', ' ');

export function AdminOverview() {
  useTitle('Admin overview');
  const { can } = adminAuth.useAuth();
  const state = useApi('/admin/overview', { every: 60_000 });
  return (
    <>
      <PageHeader title="Overview" />
      <Loaded state={state} rows={6}>
        {({ totals: t, revenue, activity, setup }) => {
          const missing = Object.keys(SETUP).filter((k) => !setup[k]);
          const groups = [
            ['People and vehicles', [['Registered users', t.users, '/admin/users'], ['Vehicles', t.vehicles, '/admin/vehicles']]],
            ['QR codes', [['Active', t.active_qr, '/admin/qr-codes?status=active'], ['Inactive', t.inactive_qr, '/admin/qr-codes']]],
            ['Subscriptions', [['Active', t.active_subscriptions, '/admin/subscriptions?status=active'], ['Expired', t.expired_subscriptions, '/admin/subscriptions?status=expired']]],
            ['No subscription', [['Users who never subscribed', t.users_without_subscription, '/admin/users?status=no_subscription']]],
            t.payments_successful !== undefined && ['Razorpay payments', [['Successful', t.payments_successful, '/admin/payments?status=paid'], ['Failed', t.payments_failed, '/admin/payments?status=failed']]],
            ['Waiting', [['Courier orders', t.pending_courier, '/admin/courier?status=open'], ['Contact requests', t.open_requests, '/admin/requests']]],
          ].filter(Boolean);
          return (
            <div className="space-y-6">
              {can('settings.write') && missing.length > 0 && <Card><h2 className="text-xl">Finish setting up</h2><ul className="mt-3 grid gap-2 sm:grid-cols-2">{Object.keys(SETUP).map((k) => { const [text, to] = SETUP[k]; const Icon = setup[k] ? CircleCheck : CircleAlert; return <li key={k} className="flex items-center gap-2.5"><Icon className={`size-5 shrink-0 ${setup[k] ? 'text-good' : 'text-warn'}`} />{setup[k] ? <span className="text-muted line-through">{text}</span> : to ? <Link className="font-semibold underline underline-offset-4" to={to}>{text}</Link> : text}</li>; })}</ul></Card>}
              {t.payments_to_review > 0 && can('payments.read') && <Link to="/admin/payments?status=needs_review" className="flex items-center gap-3 rounded-xl bg-bad-bg px-4 py-3 font-semibold text-bad"><CircleAlert className="size-5" />{plural(t.payments_to_review, 'payment')} to review</Link>}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{groups.map(([title, items]) => <Card key={title} className="!p-0"><h2 className="border-b border-line px-5 py-3 text-lg">{title}</h2><dl className={`grid divide-x divide-line ${items.length > 1 ? 'grid-cols-2' : ''}`}>{items.map(([text, value, to]) => <Link key={text} to={to} className="px-5 py-4 hover:bg-paper"><dt className="text-sm text-muted">{text}</dt><dd className="font-display text-3xl font-bold text-navy">{number(value)}</dd></Link>)}</dl></Card>)}</div>
              <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
                {t.revenue_paise !== undefined && <Revenue total={t.revenue_paise} rows={revenue} />}
                <Card><h2 className="mb-2 text-xl">Recent activity</h2>{activity.length ? <ul className="divide-y divide-line">{activity.map((a) => <li key={a.id} className="flex justify-between gap-4 py-2.5"><span className="min-w-0"><span className="block font-medium text-navy first-letter:uppercase">{activityText(a)}</span><span className="text-sm text-muted">{a.actor_name ?? { system: 'System', public: 'Visitor' }[a.actor_type]}</span></span><span className="shrink-0 text-sm text-muted">{ago(a.created_at)}</span></li>)}</ul> : <p className="text-muted">Nothing has happened yet.</p>}</Card>
              </div>
            </div>
          );
        }}
      </Loaded>
    </>
  );
}

const monthName = (m, style = 'short') => new Date(`${m}-15`).toLocaleDateString('en-IN', { month: style, ...(style === 'long' && { year: 'numeric' }) });

/** Fills gaps so a month without sales is visibly zero. */
function lastMonths(rows, count = 12) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 15);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return rows.find((r) => r.month === month) ?? { month, net_paise: 0, payments: 0 };
  });
}

function Revenue({ total, rows }) {
  const [active, setActive] = useState(null);
  const [table, setTable] = useState(false);
  const data = lastMonths(rows);
  const max = Math.max(...data.map((d) => d.net_paise), 1);
  const best = data.findIndex((d) => d.net_paise === max);
  const shown = active ?? (best >= 0 ? best : null);
  return (
    <Card>
      <div className="flex items-start justify-between gap-4"><div><h2 className="text-lg text-muted">Total revenue, after refunds</h2><p className="font-display text-4xl font-bold text-navy">{rupees(total)}</p></div><Button size="sm" variant="ghost" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button></div>
      {table ? <table className="mt-4 w-full"><thead><tr className="text-left text-sm text-muted"><th className="py-1.5">Month</th><th className="text-right">Payments</th><th className="text-right">Net revenue</th></tr></thead><tbody className="divide-y divide-line">{data.map((d) => <tr key={d.month}><td className="py-1.5">{monthName(d.month, 'long')}</td><td className="text-right tabular-nums">{d.payments}</td><td className="text-right tabular-nums">{rupees(d.net_paise)}</td></tr>)}</tbody></table> : (
        <figure className="mt-6"><figcaption className="mb-2 text-sm text-muted" aria-live="polite">{shown !== null && <><strong className="text-navy">{rupees(data[shown].net_paise)}</strong> in {monthName(data[shown].month, 'long')}, {plural(data[shown].payments, 'payment')}</>}</figcaption>
          <div className="flex h-44 border-b border-mist" onMouseLeave={() => setActive(null)}>
            {data.map((d, i) => <button key={d.month} type="button" aria-label={`${monthName(d.month, 'long')}: ${rupees(d.net_paise)}, ${plural(d.payments, 'payment')}`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} className="flex h-full grow basis-0 items-end justify-center"><span className={`w-[55%] max-w-6 rounded-t-[4px] transition-colors ${active === null || active === i ? 'bg-navy-3' : 'bg-mist'}`} style={{ height: d.net_paise ? `${Math.max(2, (d.net_paise / max) * 100)}%` : 0 }} /></button>)}
          </div>
          <div aria-hidden="true" className="mt-1.5 flex text-center text-xs text-muted">{data.map((d, i) => <span key={d.month} className={`grow basis-0 ${i % 2 ? 'max-sm:invisible' : ''}`}>{monthName(d.month)}</span>)}</div>
        </figure>
      )}
    </Card>
  );
}
