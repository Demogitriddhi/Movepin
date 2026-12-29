import { CreditCard, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { SubscribeModal } from '../../components/SubscribeModal.jsx';
import { Button, Confirm, DataTable, PageHeader, Pagination, Plate, Status } from '../../components/ui.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { date, label, rupees } from '../../lib/format.js';

export function Subscriptions() {
  useTitle('Subscriptions');
  const state = useApi('/subscriptions');
  const [paying, setPaying] = useState(null);
  const [confirm, setConfirm] = useState(null);
  return (
    <>
      <PageHeader title="Subscriptions" note="Renew any time. The new term starts when the current one ends." />
      <Loaded state={state} isEmpty={(d) => !d.items.length} empty={<Empty icon={CreditCard} title="No subscriptions yet" action={<Button variant="primary" to="/app/vehicles">Go to my vehicles</Button>}>Subscribe for a vehicle to get its QR code.</Empty>}>
        {({ items }) => (
          <DataTable rows={items} columns={[
            { label: 'Vehicle', render: (s) => <Plate size="sm" value={s.registration_number} /> },
            { label: 'Plan', render: (s) => s.plan_name },
            { label: 'Status', render: (s) => <Status value={s.status} /> },
            { label: 'Started', nowrap: true, render: (s) => date(s.starts_at) },
            { label: 'Ends', nowrap: true, render: (s) => (s.starts_at ? date(s.expires_at) : 'Not yet') },
          ]} actions={(s) => <>
            {s.status === 'active' && <Button size="sm" variant="ghost" onClick={() => setConfirm({ title: 'Cancel this subscription?', body: `The QR code for ${s.registration_number} stops working now, and the time left until ${date(s.expires_at)} is lost. Cancelling does not refund the payment.`, action: 'Cancel subscription', cancelLabel: 'Keep subscription', danger: true, onConfirm: async () => { await api.post(`/subscriptions/${s.id}/cancel`); state.reload(); } })}>Cancel</Button>}
            {s.status !== 'suspended' && <Button size="sm" variant="outline" onClick={() => setPaying({ ...s, subscription_status: s.status })}>{s.starts_at ? 'Renew' : 'Pay'}</Button>}
          </>} />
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
      <PageHeader title="Payment history" />
      <Loaded state={state} isEmpty={(d) => !d.total} empty={<Empty icon={CreditCard} title="No payments yet">Your payments and refunds will be listed here.</Empty>}>
        {(d) => <>
          <DataTable rows={d.items} columns={[
            { label: 'Date', nowrap: true, render: (p) => date(p.paid_at ?? p.created_at) },
            { label: 'Vehicle', render: (p) => <Plate size="sm" value={p.registration_number} /> },
            { label: 'For', render: (p) => `${p.plan_name}${p.purpose === 'renewal' ? ', renewal' : ''}` },
            { label: 'Amount', nowrap: true, render: (p) => <>{rupees(p.amount_paise)}{p.gst_paise > 0 && <span className="block text-sm text-muted">{rupees(p.base_paise)} + {rupees(p.gst_paise)} GST</span>}{p.refunded_paise > 0 && <span className="block text-sm text-muted">{rupees(p.refunded_paise)} refunded</span>}</> },
            { label: 'Status', render: (p) => <><Status value={p.status} />{['failed', 'cancelled'].includes(p.status) && p.error_description && <span className="block text-sm text-muted">{p.error_description}</span>}</> },
            { label: 'Covers', render: (p) => (p.period_end ? <><span className="whitespace-nowrap">{date(p.period_start)}</span> to <span className="whitespace-nowrap">{date(p.period_end)}</span></> : <span className="text-muted">None</span>) },
            { label: 'Payment ID', render: (p) => <span className="text-sm">{p.razorpay_payment_id ?? label('none')}</span> },
          ]} actions={(p) => ['pending', 'failed', 'cancelled'].includes(p.status) && p.razorpay_order_id && <Button size="sm" variant="outline" icon={RefreshCw} busy={busy === p.id} onClick={async () => { await run(p.id, () => api.post(`/payments/${p.id}/refresh`), 'Status updated'); state.reload(); }}>Check status</Button>} />
          <Pagination {...d} onPage={setPage} />
        </>}
      </Loaded>
    </>
  );
}
