import { CreditCard, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { groupBy, Panel, TermBar, Top } from '../../components/dash.jsx';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { subscriptionsChanged } from '../../components/QrCounter.jsx';
import { SubscribeModal } from '../../components/SubscribeModal.jsx';
import { Button, Confirm, Pagination, Plate, Status } from '../../components/ui.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { covered, date, daysLeft, month, number, rupees } from '../../lib/format.js';

export function Subscriptions() {
  useTitle('Subscriptions');
  const state = useApi('/subscriptions');
  const [paying, setPaying] = useState(null);
  const [confirm, setConfirm] = useState(null);
  return (
    <>
      <Top title="Subscriptions" note="Renew any time. The new term starts when the current one ends." />
      <Loaded state={state} isEmpty={(d) => !d.items.length} empty={<Empty icon={CreditCard} title="No subscriptions yet" action={<Button variant="primary" to="/dashboard/vehicles">Go to my vehicles</Button>}>Subscribe for a vehicle to get its QR code.</Empty>}>
        {({ items }) => (
          <div className="grid gap-5 lg:grid-cols-2">{items.map((s) => {
            const left = s.starts_at ? daysLeft(s.expires_at) : 0;
            return (
              <Panel key={s.id} as="article" className="flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-3"><Plate value={s.registration_number} /><Status value={s.status} /></div>
                <p className="mt-3 text-muted">{s.brand} {s.model}, {s.plan_name}</p>
                {covered({ ...s, subscription_status: s.status }) ? <div className="mt-6">
                  <p className={left <= 30 ? 'text-bad' : 'text-navy'}><span className="font-display text-5xl leading-none font-bold">{number(left)}</span> {left === 1 ? 'day' : 'days'} left</p>
                  <div className="mt-4"><TermBar from={s.starts_at} to={s.expires_at} /></div>
                  <p className="mt-2 flex justify-between gap-4 text-sm text-muted"><span>{date(s.starts_at)}</span><span>{date(s.expires_at)}</span></p>
                </div> : <p className="mt-6">{s.starts_at ? `${date(s.starts_at)} to ${date(s.expires_at)}` : 'Starts when the payment is confirmed.'}</p>}
                <div className="mt-auto flex flex-wrap justify-end gap-2.5 pt-6">
                  {s.status === 'active' && <Button size="sm" variant="ghost" onClick={() => setConfirm({ title: 'Cancel this subscription?', body: `The QR code for ${s.registration_number} stops working now, and the time left until ${date(s.expires_at)} is lost. Cancelling does not refund the payment.`, action: 'Cancel subscription', cancelLabel: 'Keep subscription', danger: true, onConfirm: async () => { await api.post(`/subscriptions/${s.id}/cancel`); state.reload(); subscriptionsChanged(); } })}>Cancel</Button>}
                  {s.status !== 'suspended' && <Button size="sm" variant={s.status === 'active' ? 'outline' : 'primary'} onClick={() => setPaying({ ...s, subscription_status: s.status })}>{s.starts_at ? 'Renew' : 'Pay'}</Button>}
                </div>
              </Panel>
            );
          })}</div>
        )}
      </Loaded>
      {paying && <SubscribeModal vehicle={paying} onClose={() => setPaying(null)} onPaid={state.reload} />}
      <Confirm request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

export function Payments() {
  useTitle('Payment history');
  const [page, setPage] = useState(1);
  const state = useApi(`/payments?page=${page}`);
  const { run, busy } = useAction();
  return (
    <>
      <Top title="Payment history" />
      <Loaded state={state} isEmpty={(d) => !d.total} empty={<Empty icon={CreditCard} title="No payments yet">Your payments and refunds will be listed here.</Empty>}>
        {(d) => <>
          <div className="space-y-7">{groupBy(d.items, (p) => month(p.created_at)).map((g) => (
            <section key={g.key}><h2 className="mb-3 text-xl">{g.key}</h2>
              <ul className="divide-y divide-line rounded-3xl bg-white px-5 sm:px-7">{g.items.map((p) => (
                <li key={p.id} className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-3 py-5 sm:grid-cols-[9rem_1fr_auto]">
                  <div className="max-sm:col-span-2"><Plate size="sm" value={p.registration_number} /><p className="mt-1 text-sm text-muted">{date(p.paid_at ?? p.created_at)}</p></div>
                  <div className="min-w-0"><p className="font-semibold text-navy">{p.plan_name}{p.purpose === 'renewal' && ', renewal'}</p>
                    {p.period_end && <p className="text-sm text-muted">Covers {date(p.period_start)} to {date(p.period_end)}</p>}
                    {p.razorpay_payment_id && <p className="text-sm break-all text-muted">Payment ID {p.razorpay_payment_id}</p>}
                    {['failed', 'cancelled'].includes(p.status) && p.error_description && <p className="text-sm text-bad">{p.error_description}</p>}
                    {['pending', 'failed', 'cancelled'].includes(p.status) && p.razorpay_order_id && <Button className="mt-3" size="sm" variant="outline" icon={RefreshCw} busy={busy === p.id} onClick={async () => { await run(p.id, () => api.post(`/payments/${p.id}/refresh`), 'Status updated'); state.reload(); }}>Check status</Button>}</div>
                  <div className="text-right"><p className="font-display text-2xl leading-none font-bold text-navy">{rupees(p.amount_paise)}</p>
                    {p.gst_paise > 0 && <p className="mt-1 text-sm text-muted">{rupees(p.base_paise)} + {rupees(p.gst_paise)} GST</p>}{p.refunded_paise > 0 && <p className="mt-1 text-sm text-muted">{rupees(p.refunded_paise)} refunded</p>}<div className="mt-2"><Status value={p.status} /></div></div>
                </li>))}</ul>
            </section>))}</div>
          <Pagination {...d} onPage={setPage} />
        </>}
      </Loaded>
    </>
  );
}
