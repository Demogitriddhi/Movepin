import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Loaded } from '../../components/feedback.jsx';
import { ListPage, useList, UserLink } from '../../components/ListPage.jsx';
import { Button, Facts, Modal, PageHeader, Plate, Status } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { dateTime, label } from '../../lib/format.js';
import { activityText } from './Overview.jsx';

const TABS = [['requests', 'Contact requests'], ['scans', 'Scans'], ['notifications', 'Notifications'], ['activity', 'Activity log']];
export function AdminRequests() {
  useTitle('Requests and scans');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'requests';
  const View = { requests: RequestList, scans: ScanList, notifications: NotificationList, activity: ActivityList }[tab] ?? RequestList;
  return (
    <>
      <PageHeader title="Requests and scans" />
      <div role="tablist" className="mb-5 flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1 sm:inline-flex">{TABS.map(([key, text]) => <button key={key} role="tab" aria-selected={tab === key} onClick={() => setParams({ tab: key })} className={`min-h-10 rounded-lg px-4 font-semibold whitespace-nowrap ${tab === key ? 'bg-accent text-on-accent' : 'text-navy hover:bg-paper'}`}>{text}</button>)}</div>
      <View key={tab} />
    </>
  );
}

const when = { label: 'When', nowrap: true, render: (r) => dateTime(r.created_at) };
const vehicle = { label: 'Vehicle', render: (r) => <Plate size="sm" value={r.registration_number} /> };
const owner = { label: 'Owner', render: (r) => <UserLink id={r.user_id}>{r.owner_name}</UserLink> };

function RequestList() {
  const list = useList('/admin/contact-requests');
  const [open, setOpen] = useState(null);
  return <><ListPage list={list} search="Registration, owner or message" statuses={['pending', 'notified', 'acknowledged', 'resolved', 'cancelled']} emptyText="Requests appear when someone scans a card and writes to the owner." columns={[when, vehicle, owner, { label: 'Message', render: (r) => <span className="line-clamp-2">{r.message}</span> }, { label: 'Status', render: (r) => <Status value={r.status} /> }]} actions={(r) => <Button size="sm" variant="outline" onClick={() => setOpen(r)}>Details</Button>} />{open && <RequestDetail r={open} onClose={() => setOpen(null)} reload={list.reload} />}</>;
}
function RequestDetail({ r, onClose, reload }) {
  const { can } = adminAuth.useAuth();
  const { run, busy } = useAction();
  const state = useApi(`/admin/contact-requests/${r.id}/deliveries`);
  return (
    <Modal open onClose={onClose} title={label(r.request_type)}><div className="space-y-5">
      <p className="rounded-xl bg-paper px-4 py-3 break-words whitespace-pre-line">{r.message}</p>
      <Facts items={[['Status', <Status key="s" value={r.status} />], ['Sender', [r.scanner_name, r.scanner_phone && `+91 ${r.scanner_phone}`].filter(Boolean).join(', ') || 'Not given'], r.owner_reply && ['Owner’s reply', r.owner_reply], ['Sent', dateTime(r.created_at)], ['Notified', dateTime(r.notified_at)], ['Acknowledged', dateTime(r.acknowledged_at)], ['Resolved', dateTime(r.resolved_at)]]} />
      <div><h3 className="mb-2 text-lg">Alerts to the owner</h3><Loaded state={state} rows={1}>{(d) => <ul className="divide-y divide-line">{d.items.map((n) => <li key={n.id} className="flex items-center justify-between gap-3 py-2"><span>{label(n.channel)}{n.error && <span className="block text-sm text-muted">{n.error}</span>}</span><Status value={n.status} /></li>)}</ul>}</Loaded></div>
      {can('requests.write') && !['resolved', 'cancelled'].includes(r.status) && <Button className="w-full" variant="outline" busy={busy === 'r'} onClick={async () => { await run('r', () => api.patch(`/admin/contact-requests/${r.id}`, { status: 'resolved' }), 'Marked as resolved'); reload(); onClose(); }}>Mark resolved</Button>}
    </div></Modal>
  );
}
const ScanList = () => <ListPage list={useList('/admin/scans')} search="Registration, card reference or owner" statuses={[{ value: 'shown', label: 'Page shown' }, { value: 'unavailable', label: 'Page hidden' }]} emptyText="Each scan is logged here." columns={[when, vehicle, owner, { label: 'Card', nowrap: true, render: (s) => s.reference }, { label: 'Device', render: (s) => s.device ?? 'Erased' }, { label: 'Page', render: (s) => (s.result === 'shown' ? 'Shown' : 'Hidden') }]} />;
const NotificationList = () => <ListPage list={useList('/admin/notifications')} search="Title or owner" statuses={['queued', 'sent', 'failed', 'skipped']} emptyText="Every alert and its delivery result is listed here." columns={[when, owner, { label: 'Channel', render: (n) => label(n.channel) }, { label: 'Title', render: (n) => n.title }, { label: 'Status', render: (n) => <><Status value={n.status} />{n.error && <span className="block text-sm text-muted">{n.error}</span>}</> }]} />;
const ActivityList = () => <ListPage list={useList('/admin/activity')} dates={false} search="Action, e.g. payment or courier" emptyText="Actions by owners, staff and the system are logged here." columns={[when, { label: 'Action', render: (a) => <span className="inline-block first-letter:uppercase">{activityText(a)}</span> }, { label: 'By', render: (a) => `${a.actor_name ?? { system: 'System', public: 'Visitor' }[a.actor_type]}${a.actor_type === 'admin' ? ' (staff)' : ''}` }, { label: 'Record', render: (a) => (a.entity_type ? `${label(a.entity_type)} ${a.entity_id ?? ''}` : '') }]} />;
