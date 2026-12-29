import { useState } from 'react';
import { Loaded } from '../../components/feedback.jsx';
import { ListPage, useList, UserLink } from '../../components/ListPage.jsx';
import { Button, Confirm, Facts, Modal, PageHeader, Plate, Status } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { date, dateTime, number } from '../../lib/format.js';

export function AdminQrCodes() {
  useTitle('QR codes');
  const list = useList('/admin/qr-codes');
  const [open, setOpen] = useState(null);
  return (
    <>
      <PageHeader title="QR codes" />
      <ListPage list={list} search="Card reference, registration or owner" statuses={['active', 'inactive', 'suspended', 'expired', 'replaced']} emptyText="QR codes are created when payments are confirmed." columns={[
        { label: 'Reference', nowrap: true, render: (q) => <span className="font-semibold text-navy">{q.reference}</span> },
        { label: 'Vehicle', render: (q) => <Plate size="sm" value={q.registration_number} /> },
        { label: 'Owner', render: (q) => <UserLink id={q.user_id}>{q.owner_name}</UserLink> },
        { label: 'Status', render: (q) => <Status value={q.status} /> },
        { label: 'Scans', render: (q) => number(q.scan_count) },
        { label: 'Valid until', nowrap: true, render: (q) => date(q.expires_at) },
      ]} actions={(q) => <Button size="sm" variant="outline" onClick={() => setOpen(q.id)}>Manage</Button>} />
      {open && <Detail id={open} onClose={() => { setOpen(null); list.reload(); }} onReplaced={setOpen} />}
    </>
  );
}

function Detail({ id, onClose, onReplaced }) {
  const { can } = adminAuth.useAuth();
  const state = useApi(`/admin/qr-codes/${id}`);
  const [confirm, setConfirm] = useState(null);
  const change = (status, title, body, action, danger) => setConfirm({ title, body, action, danger, reason: status !== 'active', onConfirm: async (reason) => { await api.post(`/admin/qr-codes/${id}/status`, { status, reason: status === 'active' ? '' : reason }); state.reload(); } });
  return (
    <>
      <Modal open wide onClose={onClose} title="QR code"><Loaded state={state}>{({ qr: q, scans }) => (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3"><Plate value={q.registration_number} /><Status value={q.status} /></div>
          <Facts items={[['Reference', q.reference], ['Owner', q.owner_name], ['Issued', dateTime(q.created_at)], ['Subscription', `${q.subscription_status ?? 'none'}, until ${date(q.expires_at)}`], ['Scans', number(q.scan_count)], ['Last scan', dateTime(q.last_scanned_at)]]} />
          {can('qr.write') && q.status !== 'replaced' && <div className="flex flex-wrap gap-2.5">
            {q.status !== 'active' && <Button variant="primary" onClick={() => change('active', 'Activate this QR code?', 'The scan page will show the vehicle again.', 'Activate')}>Activate</Button>}
            {q.status === 'active' && <Button variant="outline" onClick={() => change('inactive', 'Deactivate this QR code?', 'The scan page will be hidden. The owner can turn it back on.', 'Deactivate')}>Deactivate</Button>}
            {q.status !== 'suspended' && <Button variant="outline" onClick={() => change('suspended', 'Suspend this QR code?', 'The scan page will be hidden and the owner cannot turn it back on.', 'Suspend', true)}>Suspend</Button>}
            <Button variant="outline" onClick={() => setConfirm({ title: 'Replace this QR code?', body: 'The current code stops working for good, including on printed cards.', action: 'Replace code', danger: true, reason: true, onConfirm: async (reason) => onReplaced((await api.post(`/admin/qr-codes/${id}/regenerate`, { reason })).qr.id) })}>Replace</Button>
          </div>}
          <div><h3 className="mb-2 text-lg">Latest scans</h3>{scans.length ? <ul className="max-h-56 divide-y divide-line overflow-y-auto">{scans.map((s) => <li key={s.id} className="flex justify-between gap-3 py-2"><span>{dateTime(s.created_at)}</span><span className="text-muted">{s.device ?? 'Erased'}{s.result === 'unavailable' && ', page hidden'}</span></li>)}</ul> : <p className="text-muted">Not scanned yet.</p>}</div>
        </div>
      )}</Loaded></Modal>
      <Confirm request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
