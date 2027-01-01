import { Copy, Download, FileText, Power, QrCode, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { QrCard } from '../../components/brand.jsx';
import { Top } from '../../components/dash.jsx';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { Button, Confirm, Facts, Modal, Plate, Status } from '../../components/ui.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api, API_URL, download } from '../../lib/api.js';
import { covered, date, dateTime, number } from '../../lib/format.js';

export function QrCodes() {
  useTitle('My QR codes');
  const state = useApi('/qr-codes');
  const [params, setParams] = useSearchParams();
  const open = params.get('open');
  return (
    <>
      <Top title="My QR codes" note="Download a code, switch it off, or replace it if a card is lost." />
      <Loaded state={state} isEmpty={(d) => !d.items.length} empty={<Empty icon={QrCode} title="No QR codes yet" action={<Button variant="primary" to="/dashboard/vehicles">Go to my vehicles</Button>}>A QR code is created when you subscribe for a vehicle.</Empty>}>
        {({ items }) => (
          <div className="grid gap-5 xl:grid-cols-2">
            {items.map((q) => (q.status === 'replaced' ? (
              <article key={q.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-3xl border border-dashed border-mist p-5 sm:px-7"><Plate size="sm" value={q.registration_number} /><Status value={q.status} /><p className="basis-full text-muted">{q.reference} was replaced on {date(q.replaced_at)}. It no longer works.</p></article>
            ) : (
              <article key={q.id} className="pass flex max-sm:flex-col">
                <div className="grid shrink-0 place-items-center p-5 sm:w-52">
                  {covered(q) ? <img src={`${API_URL}/qr-codes/${q.id}/image`} crossOrigin="use-credentials" alt={`QR code for ${q.registration_number}`} loading="lazy" className={`size-40 ${q.status === 'active' ? '' : 'opacity-30'}`} />
                    : <p className="grid size-40 place-items-center rounded-2xl bg-paper p-4 text-center text-sm text-muted">Renew the subscription to use this code again.</p>}
                </div>
                <div className="flex min-w-0 grow flex-col items-start gap-3 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2.5"><Plate value={q.registration_number} /><Status value={q.status} /></div>
                  <p className="text-muted">{q.brand} {q.model}<span className="block text-sm">{q.reference}, scanned {number(q.scan_count)} times</span></p>
                  <div className="mt-auto flex w-full flex-wrap gap-2.5">
                    {!covered(q) && <Button size="sm" className="grow" variant="primary" to={`/dashboard/vehicles/${q.vehicle_id}`}>Renew</Button>}
                    <Button size="sm" className="grow" variant={covered(q) ? 'dark' : 'outline'} onClick={() => setParams({ open: q.id })}>{covered(q) ? 'Manage and download' : 'View details'}</Button>
                  </div>
                </div>
              </article>
            )))}
          </div>
        )}
      </Loaded>
      {open && <QrDetail id={open} onClose={() => { setParams({}); state.reload(); }} onReplaced={(id) => { setParams({ open: id }); state.reload(); }} />}
    </>
  );
}

function QrDetail({ id, onClose, onReplaced }) {
  const state = useApi(`/qr-codes/${id}`);
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState(null);
  return (
    <>
      <Modal open wide onClose={onClose} title="QR code">
        <Loaded state={state}>
          {({ qr: q }) => (
            <div className="grid gap-7 md:grid-cols-[auto_1fr]">
              <div className="flex justify-center"><QrCard unavailable={q.status === 'replaced' ? 'This code was replaced.' : !covered(q) && 'Renew the subscription to use this code again.'} image={`${API_URL}/qr-codes/${q.id}/image`} reference={q.reference} /></div>
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-3"><Plate value={q.registration_number} /><Status value={q.status} /></div>
                <Facts items={[['Reference', q.reference], ['Issued', date(q.created_at)], ['Valid until', date(q.expires_at)], ['Scans', number(q.scan_count)], ['Last scan', dateTime(q.last_scanned_at)]]} />
                {q.status !== 'replaced' && !covered(q) && <div className="space-y-3"><p>The subscription is not active, so people who scan this code see no details. Your printed card works again as soon as you renew.</p><Button variant="primary" to={`/dashboard/vehicles/${q.vehicle_id}`}>Renew</Button></div>}
                {q.status !== 'replaced' && covered(q) && <>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <Button variant="primary" icon={FileText} busy={busy === 'pdf'} onClick={() => run('pdf', () => download(`/qr-codes/${q.id}/card.pdf`, { download: 1 }))}>Card as PDF</Button>
                    <Button variant="outline" icon={Download} busy={busy === 'png'} onClick={() => run('png', () => download(`/qr-codes/${q.id}/image`, { download: 1 }))}>Code as PNG</Button>
                    <Button variant="outline" icon={Copy} onClick={() => run('copy', () => navigator.clipboard.writeText(q.scan_url), 'Link copied')}>Copy scan link</Button>
                    {q.status !== 'suspended' && <Button variant="outline" icon={Power} busy={busy === 'toggle'} onClick={async () => { const on = q.status === 'active'; await run('toggle', () => api.post(`/qr-codes/${q.id}/${on ? 'deactivate' : 'activate'}`), on ? 'QR code switched off' : 'QR code switched on'); state.reload(); }}>{q.status === 'active' ? 'Switch off' : 'Switch on'}</Button>}
                  </div>
                  {q.status === 'suspended' ? <p className="text-muted">Our team suspended this QR code. Please contact support.</p> : (
                    <div className="border-t border-line pt-4"><p className="text-muted">Card lost or copied? Replace the code. Every printed copy of the old one stops working.</p>
                      <Button className="mt-3" size="sm" variant="outline" icon={RefreshCw} onClick={() => setConfirm({ title: 'Replace this QR code?', body: 'The current code stops working immediately and cannot be brought back, including on cards already printed. The number of replacements per year is limited.', action: 'Replace code', danger: true, onConfirm: async () => { const r = await api.post(`/qr-codes/${q.id}/regenerate`); onReplaced(r.qr.id); } })}>Replace QR code</Button></div>)}
                </>}
              </div>
            </div>
          )}
        </Loaded>
      </Modal>
      <Confirm request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
