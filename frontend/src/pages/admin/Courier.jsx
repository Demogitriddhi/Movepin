import { Printer } from 'lucide-react';
import { useState } from 'react';
import { FormMessage, Loaded, Notice } from '../../components/feedback.jsx';
import { ListPage, useList } from '../../components/ListPage.jsx';
import { Button, Input, Modal, PageHeader, Plate, Select, Status } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useAction, useToast } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { rules } from '../../lib/validate.js';
import { api, download } from '../../lib/api.js';
import { date, dateTime, label, plural } from '../../lib/format.js';

const NEXT = { pending: ['processing', 'printed', 'failed'], processing: ['printed', 'dispatched', 'failed'], printed: ['dispatched', 'processing', 'failed'], dispatched: ['in_transit', 'delivered', 'failed', 'returned'], in_transit: ['delivered', 'failed', 'returned'], delivered: ['returned'], failed: ['processing', 'returned'], returned: ['processing'] };

export function AdminCourier() {
  useTitle('Courier');
  const { can } = adminAuth.useAuth();
  const list = useList('/admin/courier-orders');
  const { run, busy } = useAction();
  const [picked, setPicked] = useState([]);
  const [open, setOpen] = useState(null);
  const write = can('courier.write');
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <>
      <PageHeader title="Courier orders" note={write ? 'Tick orders to print their cards in one file, with bleed for the printer.' : undefined}>
        {write && <Button variant="primary" icon={Printer} disabled={!picked.length} busy={busy === 'print'} onClick={() => run('print', () => download('/admin/courier-orders/print', { ids: picked.join(',') }), 'Cards downloaded')}>{picked.length ? `Print ${plural(picked.length, 'card')}` : 'Print cards'}</Button>}
      </PageHeader>
      <ListPage list={list} search="Name, tracking number, pincode or registration" statuses={[{ value: 'open', label: 'To send' }, ...Object.keys(NEXT)]} emptyText="Orders are created when an owner first pays for a vehicle." columns={[
        ...(write ? [{ label: 'Print', render: (c) => <input type="checkbox" aria-label={`Select order ${c.id}`} className="size-5 accent-navy" disabled={c.qr_status === 'replaced'} checked={picked.includes(c.id)} onChange={() => toggle(c.id)} /> }] : []),
        { label: 'Order', nowrap: true, render: (c) => <><span className="font-semibold text-navy">{c.id}</span><span className="block text-sm text-muted">{date(c.order_date)}</span></> },
        { label: 'Deliver to', render: (c) => <><span className="font-medium text-navy">{c.customer_name}</span><span className="block text-sm text-muted">{c.address_line}, {c.city}, {c.state} {c.pincode}</span></> },
        { label: 'Card', render: (c) => <><Plate size="sm" value={c.registration_number} /><span className="block text-sm text-muted">{c.reference}</span></> },
        { label: 'Tracking', render: (c) => (c.tracking_number ? <>{c.tracking_number}<span className="block text-sm text-muted">{c.courier_partner}</span></> : <span className="text-muted">None</span>) },
        { label: 'Status', render: (c) => <Status value={c.status} /> },
      ]} actions={(c) => <Button size="sm" variant="outline" onClick={() => setOpen(c.id)}>{write ? 'Update' : 'View'}</Button>} />
      {open && <Order id={open} write={write} onClose={() => { setOpen(null); list.reload(); }} />}
    </>
  );
}

function Order({ id, write, onClose }) {
  const state = useApi(`/admin/courier-orders/${id}`);
  return <Modal open wide onClose={onClose} title={`Courier order ${id}`}><Loaded state={state}>{(d) => <OrderBody key={d.order.updated_at + d.events.length} {...d} write={write} reload={state.reload} />}</Loaded></Modal>;
}

/** Needed only when the order is marked as dispatched. */
const whenSending = (what, n) => Object.assign((v, all) => { const text = String(v ?? '').trim(); return !text ? (all.status === 'dispatched' ? `${what} is required to dispatch` : null) : text.length < n ? `${what} must be at least ${n} characters` : null; }, { optional: true });

function OrderBody({ order: o, events, shiprocket, write, reload }) {
  const toast = useToast();
  const { run, busy } = useAction();
  const form = useForm({ status: '', courier_partner: o.courier_partner ?? '', tracking_number: o.tracking_number ?? '', tracking_url: o.tracking_url ?? '', note: '' }, {
    rules: { courier_partner: whenSending('Courier partner', 2), tracking_number: whenSending('Tracking number', 3), tracking_url: rules.optional((v) => (/^https?:\/\/[^\s.]+\.\S+$/i.test(v.trim()) ? null : 'Enter a full web address, starting with https://')) },
    submit: async ({ status, ...v }) => { await api.patch(`/admin/courier-orders/${o.id}`, { ...v, ...(status && { status }) }); toast('Order updated'); reload(); },
  });
  return (
    <div className="grid gap-7 md:grid-cols-2">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3"><Plate value={o.registration_number} /><Status value={o.status} /></div>
        <address className="not-italic"><strong className="text-navy">{o.customer_name}</strong><br />{o.address_line}<br />{o.city}, {o.state} {o.pincode}<br />+91 {o.phone}</address>
        {o.qr_status === 'replaced' && <Notice>This card carries a replaced QR code. Do not send it.</Notice>}
        <div><h3 className="mb-1.5 text-lg">History</h3><ul className="max-h-52 space-y-2 overflow-y-auto">{[...events].reverse().map((e, i) => <li key={i}><span className="font-medium text-navy">{label(e.status)}</span>{e.note && `: ${e.note}`}<span className="block text-sm text-muted">{dateTime(e.created_at)}</span></li>)}</ul></div>
      </div>
      {write && <form onSubmit={form.onSubmit} noValidate className="space-y-4"><FormMessage>{form.message}</FormMessage>
        <Select label="Move to" options={[{ value: '', label: `Keep as ${label(o.status).toLowerCase()}` }, ...NEXT[o.status].map((s) => ({ value: s, label: label(s) }))]} {...form.field('status')} />
        <Input label="Courier partner" placeholder="India Post" maxLength={80} {...form.field('courier_partner')} required={form.values.status === 'dispatched'} /><Input label="Tracking number" maxLength={80} {...form.field('tracking_number')} required={form.values.status === 'dispatched'} /><Input label="Tracking link" optional type="url" placeholder="https://" {...form.field('tracking_url')} /><Input label="Note" optional maxLength={300} hint="The owner can see it." {...form.field('note')} />
        <div className="flex flex-wrap gap-2.5"><Button type="submit" variant="primary" busy={form.busy}>Save</Button>{shiprocket && ['processing', 'printed'].includes(o.status) && !o.tracking_number && <Button variant="outline" busy={busy === 'book'} onClick={async () => { await run('book', () => api.post(`/admin/courier-orders/${o.id}/book`), 'Booked with Shiprocket'); reload(); }}>Book with Shiprocket</Button>}</div>
      </form>}
    </div>
  );
}
