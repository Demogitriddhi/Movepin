import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Empty, FormMessage, Loaded } from '../../components/feedback.jsx';
import { ListPage, useList, UserLink } from '../../components/ListPage.jsx';
import { Button, Confirm, DataTable, Facts, Input, Modal, PageHeader, Plate, Status, Switch, Textarea } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { api } from '../../lib/api.js';
import { date, dateTime, label, percent, plural, rupees } from '../../lib/format.js';
import { rules } from '../../lib/validate.js';

const toPaise = (v) => Math.round(Number(v) * 100);
const money = (v) => (Number(v) >= 1 && /^\d+(\.\d{1,2})?$/.test(String(v).trim()) ? null : 'Enter an amount in rupees, e.g. 365');

export function AdminSubscriptions() {
  useTitle('Subscriptions');
  const [params, setParams] = useSearchParams();
  const plans = params.get('tab') === 'plans';
  return (
    <>
      <PageHeader title="Subscriptions" />
      <div role="tablist" className="mb-5 inline-flex gap-1 rounded-xl border border-line bg-white p-1">{[['', 'Subscriptions'], ['plans', 'Plans and prices']].map(([key, text]) => <button key={key} role="tab" aria-selected={plans === Boolean(key)} onClick={() => setParams(key ? { tab: key } : {})} className={`min-h-10 rounded-lg px-4 font-semibold ${plans === Boolean(key) ? 'bg-accent text-on-accent' : 'text-navy hover:bg-paper'}`}>{text}</button>)}</div>
      {plans ? <Plans /> : <SubscriptionList />}
    </>
  );
}

function SubscriptionList() {
  const { can } = adminAuth.useAuth();
  const list = useList('/admin/subscriptions');
  const [extending, setExtending] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const ask = (s, path, body, title, text, action, danger) => setConfirm({ title, body: text, action, danger, reason: true, onConfirm: async (reason) => { await api.post(`/admin/subscriptions/${s.id}/${path}`, { ...body, reason }); list.reload(); } });
  return (
    <>
      <p className="mb-3 text-sm text-muted">Dates filter by expiry.</p>
      <ListPage list={list} search="Registration or owner" statuses={['active', 'expired', 'pending', 'cancelled', 'suspended']} emptyText="Subscriptions start when owners pay." columns={[
        { label: 'Vehicle', render: (s) => <Plate size="sm" value={s.registration_number} /> },
        { label: 'Owner', render: (s) => <UserLink id={s.user_id}>{s.owner_name}</UserLink> },
        { label: 'Plan', render: (s) => s.plan_name }, { label: 'Status', render: (s) => <Status value={s.status} /> },
        { label: 'Started', nowrap: true, render: (s) => date(s.starts_at) }, { label: 'Expires', nowrap: true, render: (s) => date(s.expires_at) },
      ]} actions={can('subscriptions.write') ? (s) => s.starts_at && <>
        <Button size="sm" variant="outline" onClick={() => setExtending(s)}>Renew</Button>
        {s.status === 'active' && <Button size="sm" variant="ghost" onClick={() => ask(s, 'suspend', { suspended: true }, 'Suspend this subscription?', 'The QR page will be hidden until you restore it.', 'Suspend', true)}>Suspend</Button>}
        {s.status === 'suspended' && <Button size="sm" variant="ghost" onClick={() => ask(s, 'suspend', { suspended: false }, 'Restore this subscription?', 'The QR page will work again if the term has not ended.', 'Restore')}>Restore</Button>}
        {s.status !== 'cancelled' && <Button size="sm" variant="ghost" onClick={() => ask(s, 'cancel', {}, 'Cancel this subscription?', 'The QR code stops working. This does not refund the payment.', 'Cancel subscription', true)}>Cancel</Button>}
      </> : undefined} />
      {extending && <Extend sub={extending} onClose={() => setExtending(null)} onSaved={() => { setExtending(null); list.reload(); }} />}
      <Confirm request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

function Extend({ sub, onClose, onSaved }) {
  const toast = useToast();
  const form = useForm({ days: 365, reason: '' }, { rules: { reason: rules.min('Reason', 3), days: rules.whole('Days', 1, 1095) }, submit: async (v) => { const r = await api.post(`/admin/subscriptions/${sub.id}/renew`, { days: Number(v.days), reason: v.reason }); toast(`Now runs until ${date(r.subscription.expires_at)}`); onSaved(); } });
  return <Modal open onClose={onClose} title="Renew without payment"><form onSubmit={form.onSubmit} noValidate className="space-y-5"><p>Adds time to {sub.registration_number} without charging the owner. It is not counted as revenue.</p><FormMessage>{form.message}</FormMessage><Input label="Days to add" type="number" min={1} max={1095} {...form.field('days')} /><Textarea label="Reason" rows={2} maxLength={300} hint="Saved in the activity log." {...form.field('reason')} /><div className="flex justify-end gap-2.5"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={form.busy}>Add time</Button></div></form></Modal>;
}

function Plans() {
  const { can } = adminAuth.useAuth();
  const state = useApi('/admin/plans');
  const [editing, setEditing] = useState(null);
  const add = can('plans.write') && <Button variant="primary" icon={Plus} onClick={() => setEditing({})}>Create plan</Button>;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-muted">A new price applies to new payments only.</p>{add}</div>
      <Loaded state={state} isEmpty={(d) => !d.items.length} empty={<Empty title="No plans yet">Owners cannot subscribe until you create an active plan.</Empty>}>
        {({ items }) => <DataTable rows={items} columns={[{ label: 'Plan', render: (p) => <><span className="font-semibold text-navy">{p.name}</span><span className="block text-sm text-muted">{p.code}</span></> }, { label: 'Base price', nowrap: true, render: (p) => rupees(p.price_paise) }, { label: 'GST', nowrap: true, render: (p) => `${rupees(p.gst_paise)} (${percent(p.gst_rate_bps)})` }, { label: 'Total', nowrap: true, render: (p) => rupees(p.total_paise) }, { label: 'Term', nowrap: true, render: (p) => plural(p.duration_days, 'day') }, { label: 'Active subscriptions', render: (p) => p.active_subscriptions }, { label: 'On sale', render: (p) => <Status value={p.is_active ? 'active' : 'inactive'}>{p.is_active ? 'On sale' : 'Hidden'}</Status> }]} actions={can('plans.write') ? (p) => <Button size="sm" variant="outline" onClick={() => setEditing(p)}>Edit</Button> : undefined} />}
      </Loaded>
      {editing && <PlanForm plan={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
    </>
  );
}

function PlanForm({ plan, onClose, onSaved }) {
  const toast = useToast();
  const form = useForm({ name: plan.name ?? '', code: plan.code ?? '', description: plan.description ?? '', price: plan.price_paise ? String(plan.price_paise / 100) : '', gst: String((plan.gst_rate_bps ?? 1800) / 100), duration_days: plan.duration_days ?? 365, is_active: plan.id ? Boolean(plan.is_active) : true, sort_order: plan.sort_order ?? 0 }, {
    rules: { name: rules.min('Plan name', 2), code: (v) => (/^[a-z0-9-]{2,40}$/.test(String(v).trim().toLowerCase()) ? null : 'Use lower-case letters, numbers and hyphens'), price: money, gst: (v) => (/^\d+(\.\d{1,2})?$/.test(String(v).trim()) && Number(v) <= 40 ? null : 'Enter a rate from 0 to 40'), duration_days: rules.whole('Term', 1, 1825) },
    submit: async ({ price, gst, ...v }) => {
      const body = { ...v, price_paise: toPaise(price), gst_rate_bps: Math.round(Number(gst) * 100), duration_days: Number(v.duration_days), sort_order: Number(v.sort_order) };
      await (plan.id ? api.put(`/admin/plans/${plan.id}`, body) : api.post('/admin/plans', body));
      toast('Plan saved'); onSaved();
    },
  });
  return (
    <Modal open onClose={onClose} title={plan.id ? 'Edit plan' : 'Create plan'}><form onSubmit={form.onSubmit} noValidate className="space-y-5"><FormMessage>{form.message}</FormMessage>
      <div className="grid gap-5 sm:grid-cols-2"><Input label="Plan name" placeholder="Annual" {...form.field('name')} /><Input label="Code" placeholder="annual" hint="Internal. Lower case." {...form.field('code')} /><Input label="Base price, before GST (₹)" inputMode="decimal" {...form.field('price')} /><Input label="GST rate (%)" inputMode="decimal" {...form.field('gst')} /><Input label="Term in days" type="number" min={1} max={1825} {...form.field('duration_days')} /></div>
      {!money(form.values.price) && form.values.gst !== '' && Number(form.values.gst) >= 0 && <p>Owners pay <strong className="text-navy">{rupees(toPaise(form.values.price) + Math.round(toPaise(form.values.price) * Number(form.values.gst) / 100))}</strong> including GST.</p>}
      <Input label="Description" optional maxLength={300} {...form.field('description')} />
      <Switch label="On sale" hint="Owners can see and buy this plan." checked={form.values.is_active} onChange={(x) => form.set('is_active', x)} />
      <div className="flex justify-end gap-2.5"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={form.busy}>Save plan</Button></div></form></Modal>
  );
}

export function AdminPayments() {
  useTitle('Payments');
  const { can } = adminAuth.useAuth();
  const list = useList('/admin/payments');
  const [open, setOpen] = useState(null);
  const [refunding, setRefunding] = useState(null);
  const toast = useToast();
  return (
    <>
      <PageHeader title="Payments" />
      <ListPage list={list} search="Order ID, payment ID, registration or customer" statuses={['paid', 'pending', 'failed', 'cancelled', 'refund_pending', 'partially_refunded', 'refunded', 'needs_review']} emptyText="Payments appear here when owners check out." columns={[
        { label: 'Date', nowrap: true, render: (p) => date(p.paid_at ?? p.created_at) }, { label: 'Customer', render: (p) => <UserLink id={p.user_id}>{p.owner_name}</UserLink> }, { label: 'Vehicle', render: (p) => <Plate size="sm" value={p.registration_number} /> }, { label: 'Amount', nowrap: true, render: (p) => rupees(p.amount_paise) },
        { label: 'Status', render: (p) => <span className="inline-flex flex-wrap gap-1.5"><Status value={p.status} />{Boolean(p.needs_review) && <Status value="failed">Review</Status>}</span> }, { label: 'Razorpay order', render: (p) => <span className="text-sm">{p.razorpay_order_id ?? 'Not created'}</span> },
      ]} actions={(p) => <Button size="sm" variant="outline" onClick={() => setOpen(p)}>Details</Button>} />
      {open && <Modal open onClose={() => setOpen(null)} title="Payment"><div className="space-y-5">
        <Facts items={[['Status', <Status key="s" value={open.status} />], ['Base price', rupees(open.base_paise)], ['GST', `${rupees(open.gst_paise)} (${percent(open.gst_rate_bps)})`], ['Total', rupees(open.amount_paise)], open.refunded_paise > 0 && ['Refunded', rupees(open.refunded_paise)], open.refund_reason && ['Refund reason', open.refund_reason], ['Plan', `${open.plan_name}, ${open.purpose}`], ['Method', label(open.method) || 'Not known'], ['Created', dateTime(open.created_at)], ['Paid', dateTime(open.paid_at)], open.period_end && ['Covers', `${date(open.period_start)} to ${date(open.period_end)}`], ['Razorpay order', open.razorpay_order_id ?? 'None'], ['Razorpay payment', open.razorpay_payment_id ?? 'None'], ['Receipt', open.receipt], open.error_description && ['Failure', open.error_description]]} />
        {Boolean(open.needs_review) && <div className="rounded-xl bg-bad-bg px-4 py-3 text-bad"><p className="font-medium">{open.review_note}</p>{can('payments.refund') && <Button className="mt-2" size="sm" variant="outline" onClick={async () => { try { toast((await api.post(`/admin/payments/${open.id}/reviewed`)).message); setOpen(null); list.reload(); } catch (e) { toast(e.message, 'bad'); } }}>Mark as reviewed</Button>}</div>}
        {can('payments.refund') && ['paid', 'partially_refunded'].includes(open.status) && <Button variant="outline" className="w-full" onClick={() => { setRefunding(open); setOpen(null); }}>Refund</Button>}
      </div></Modal>}
      {refunding && <Refund payment={refunding} onClose={() => setRefunding(null)} onDone={() => { setRefunding(null); list.reload(); }} />}
    </>
  );
}

function Refund({ payment, onClose, onDone }) {
  const toast = useToast();
  const left = payment.amount_paise - payment.refunded_paise;
  const form = useForm({ amount: String(left / 100), reason: '', cancel_subscription: true }, {
    rules: { amount: (v) => money(v) ?? (toPaise(v) > left ? `At most ${rupees(left)}` : null), reason: rules.min('Reason', 3) },
    submit: async (v) => { const r = await api.post(`/admin/payments/${payment.id}/refund`, { amount_paise: toPaise(v.amount), reason: v.reason, cancel_subscription: v.cancel_subscription }); toast(r.payment.status === 'refund_pending' ? 'Refund requested. Razorpay is processing it.' : 'Refund completed'); onDone(); },
  });
  return <Modal open onClose={onClose} title="Refund payment"><form onSubmit={form.onSubmit} noValidate className="space-y-5"><p>The money goes back to the method {payment.owner_name} paid with. A refund cannot be undone.</p><FormMessage>{form.message}</FormMessage><Input label="Amount (₹)" inputMode="decimal" {...form.field('amount')} /><Textarea label="Reason" rows={2} maxLength={300} {...form.field('reason')} /><Switch label="Cancel the subscription too" hint="The QR code will stop working." checked={form.values.cancel_subscription} onChange={(x) => form.set('cancel_subscription', x)} /><div className="flex justify-end gap-2.5"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" busy={form.busy}>Refund</Button></div></form></Modal>;
}
