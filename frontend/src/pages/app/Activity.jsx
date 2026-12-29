import { Bell, MessageSquare, Package, Phone, ScanLine } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { Button, Card, Confirm, DataTable, Input, PageHeader, Pagination, Plate, Select, Status } from '../../components/ui.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { ago, date, dateTime, label } from '../../lib/format.js';

const Tabs = ({ value, onChange, items }) => <div role="tablist" className="mb-5 inline-flex gap-1 rounded-xl border border-line bg-white p-1">{items.map(([key, text]) => <button key={key} role="tab" aria-selected={value === key} onClick={() => onChange(key)} className={`min-h-10 rounded-lg px-4 font-semibold ${value === key ? 'bg-navy text-white' : 'text-navy hover:bg-paper'}`}>{text}</button>)}</div>;

export function Scans({ onRead }) {
  useTitle('Scan notifications');
  const [tab, setTab] = useState('alerts');
  const [page, setPage] = useState(1);
  const state = useApi(tab === 'alerts' ? `/notifications?page=${page}` : `/scans?page=${page}`);
  const ready = state.url === (tab === 'alerts' ? `/notifications?page=${page}` : `/scans?page=${page}`) ? state : { ...state, data: null, error: null };
  useEffect(() => { api.post('/notifications/read-all').then(onRead).catch(() => {}); }, [onRead]);
  return (
    <>
      <PageHeader title="Scan notifications" note="Alerts about your vehicles, and a log of every scan." />
      <Tabs value={tab} onChange={(t) => { setTab(t); setPage(1); }} items={[['alerts', 'Alerts'], ['scans', 'Scan log']]} />
      <Loaded state={ready} isEmpty={(d) => !d.total} empty={<Empty icon={tab === 'alerts' ? Bell : ScanLine} title={tab === 'alerts' ? 'No alerts yet' : 'No scans yet'}>When someone scans your card, it will show up here.</Empty>}>
        {(d) => <>
          {tab === 'alerts' ? <Card className="!py-1"><ul className="divide-y divide-line">{d.items.map((n) => <li key={n.id} className="py-3.5"><Link to={n.link ?? '#'} className="flex gap-3.5"><Bell className={`mt-0.5 size-5 shrink-0 ${n.read_at ? 'text-mist' : 'text-navy'}`} /><span className="min-w-0 grow"><span className="block font-semibold text-navy">{n.title}</span><span className="block whitespace-pre-line text-muted">{n.body}</span></span><span className="shrink-0 text-sm text-muted">{ago(n.created_at)}</span></Link></li>)}</ul></Card>
            : <DataTable rows={d.items} columns={[{ label: 'When', nowrap: true, render: (s) => dateTime(s.created_at) }, { label: 'Vehicle', render: (s) => <Plate size="sm" value={s.registration_number} /> }, { label: 'Card', nowrap: true, render: (s) => s.reference }, { label: 'Device', render: (s) => s.device ?? 'Erased' }, { label: 'Page', render: (s) => (s.result === 'shown' ? 'Shown' : 'Hidden, QR was off') }]} />}
          <Pagination {...d} onPage={setPage} />
        </>}
      </Loaded>
    </>
  );
}

const REPLIES = ['On my way', 'Coming in 5 minutes', 'Coming in 15 minutes', 'Already moved'];

export function Requests() {
  useTitle('Contact requests');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [params] = useSearchParams();
  const highlighted = Number(params.get('open'));
  const state = useApi(`/contact-requests?page=${page}&status=${status}`, { every: 15_000 });
  const [confirm, setConfirm] = useState(null);
  return (
    <>
      <PageHeader title="Contact requests" note="Your reply is shown to the person who scanned your card."><Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} options={[{ value: '', label: 'All requests' }, ...['notified', 'acknowledged', 'resolved', 'cancelled'].map((s) => ({ value: s, label: label(s) }))]} /></PageHeader>
      <Loaded state={state} isEmpty={(d) => !d.total} empty={<Empty icon={MessageSquare} title="No requests">Messages from people who scan your card appear here.</Empty>}>
        {(d) => <><div className="space-y-4">{d.items.map((r) => <RequestCard key={r.id} r={r} highlighted={r.id === highlighted} reload={state.reload} confirm={setConfirm} />)}</div><Pagination {...d} onPage={setPage} /></>}
      </Loaded>
      <Confirm request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

function RequestCard({ r, highlighted, reload, confirm }) {
  const { run, busy } = useAction();
  const [reply, setReply] = useState('');
  const open = !['resolved', 'cancelled'].includes(r.status);
  const update = async (status, owner_reply = '') => { await run(status, () => api.patch(`/contact-requests/${r.id}`, { status, owner_reply }), status === 'resolved' ? 'Marked as resolved' : 'Reply sent'); setReply(''); reload(); };
  return (
    <Card as="article" className={highlighted ? 'ring-2 ring-navy' : ''}>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-3"><Plate size="sm" value={r.registration_number} /><span className="text-sm text-muted">{label(r.request_type)}, {ago(r.created_at)}</span></div><Status value={r.status} /></div>
      <p className="mt-3 text-lg break-words whitespace-pre-line text-navy">{r.message}</p>
      {(r.scanner_name || r.scanner_phone) && <p className="mt-1 text-muted">From {r.scanner_name ?? 'someone'}{r.scanner_phone && `, +91 ${r.scanner_phone}`}</p>}
      {r.owner_reply && <p className="mt-3 rounded-xl bg-paper px-4 py-2.5">You replied: <strong className="text-navy">{r.owner_reply}</strong></p>}
      {open && <>
        <div className="mt-4 flex flex-wrap gap-2">{REPLIES.map((t) => <button key={t} type="button" disabled={Boolean(busy)} onClick={() => update('acknowledged', t)} className="min-h-10 rounded-full border border-line px-4 font-medium transition-colors hover:border-navy">{t}</button>)}</div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (reply.trim().length > 1) update('acknowledged', reply); }}><div className="grow"><Input id={`reply-${r.id}`} aria-label="Write a reply" placeholder="Or write a reply" maxLength={200} value={reply} onChange={(e) => setReply(e.target.value)} /></div><Button type="submit" busy={busy === 'acknowledged'} disabled={reply.trim().length < 2}>Send</Button></form>
        <div className="mt-4 flex flex-wrap gap-2.5 border-t border-line pt-4">
          {r.scanner_phone && <Button size="sm" variant="primary" icon={Phone} href={`tel:+91${r.scanner_phone}`}>Call back</Button>}
          <Button size="sm" variant="outline" busy={busy === 'resolved'} onClick={() => update('resolved')}>Mark resolved</Button>
          <Button size="sm" variant="ghost" onClick={() => confirm({ title: 'Block this sender?', body: 'They cannot message you about any of your vehicles for 7 days. People on the same network may be blocked too.', action: 'Block for 7 days', danger: true, onConfirm: () => api.post(`/contact-requests/${r.id}/block`) })}>Block sender</Button>
        </div>
      </>}
    </Card>
  );
}

const STAGES = ['pending', 'processing', 'printed', 'dispatched', 'in_transit', 'delivered'];
export function Deliveries() {
  useTitle('Deliveries');
  const state = useApi('/courier-orders');
  return (
    <>
      <PageHeader title="Card deliveries" note="Cards go to the address in your profile. Changes apply until a card is printed." />
      <Loaded state={state} isEmpty={(d) => !d.items.length} empty={<Empty icon={Package} title="No deliveries yet">Your card is ordered automatically when you subscribe.</Empty>}>
        {({ items }) => (
          <div className="space-y-5">{items.map((c) => {
            const stage = STAGES.indexOf(c.status);
            return (
              <Card key={c.id} as="article">
                <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-3"><Plate size="sm" value={c.registration_number} /><span className="text-muted">Ordered {date(c.order_date)}</span></div><Status value={c.status} /></div>
                {stage >= 0 && <div aria-hidden="true" className="mt-5 grid grid-cols-6 gap-1.5">{STAGES.map((s, i) => <div key={s}><div className={`h-1.5 rounded-full ${i <= stage ? 'bg-navy' : 'bg-line'}`} /><p className={`mt-1.5 hidden text-sm sm:block ${i === stage ? 'font-semibold text-navy' : 'text-muted'}`}>{label(s)}</p></div>)}</div>}
                <div className="mt-5 grid gap-6 sm:grid-cols-2">
                  <div><h3 className="mb-1">Delivering to</h3><p>{c.customer_name}<br />{c.address_line}<br />{c.city}, {c.state} {c.pincode}</p>
                    {c.tracking_number && <p className="mt-3">{c.courier_partner}: <strong className="text-navy">{c.tracking_number}</strong>{c.tracking_url && <> <a className="font-semibold underline underline-offset-4" href={c.tracking_url} target="_blank" rel="noreferrer">Track</a></>}</p>}</div>
                  <div><h3 className="mb-1">History</h3><ul className="space-y-1.5">{[...c.events].reverse().map((e) => <li key={`${e.created_at}${e.status}${e.note}`}><span className="font-medium text-navy">{label(e.status)}</span>{e.note && `: ${e.note}`}<span className="block text-sm text-muted">{dateTime(e.created_at)}</span></li>)}</ul></div>
                </div>
              </Card>
            );
          })}</div>
        )}
      </Loaded>
    </>
  );
}
