import { Check } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { FormMessage, LoadError, PageLoader } from '../../components/feedback.jsx';
import { Button, Plate } from '../../components/ui.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api } from '../../lib/api.js';
import { dateTime } from '../../lib/format.js';
import { ScanShell } from './ScanPage.jsx';

const HEADLINE = { pending: 'Request sent', notified: 'The owner has been alerted', acknowledged: 'The owner has seen it', resolved: 'Marked as resolved', cancelled: 'Request cancelled' };

export function RequestStatus() {
  const { token } = useParams();
  const { state } = useLocation();
  const status = useApi(`/public/requests/${token}`, { every: 8000 });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useTitle('Your request');
  if (!status.data) return <ScanShell>{status.error ? <LoadError error={status.error} onRetry={status.reload} /> : <PageLoader />}</ScanShell>;

  const r = status.data.request;
  const steps = [['Sent', r.created_at], ['Owner alerted', r.notified_at ?? r.acknowledged_at], ['Owner replied', r.acknowledged_at], ['Resolved', r.resolved_at]];
  const open = !['resolved', 'cancelled'].includes(r.status);
  const cancel = async () => {
    setBusy(true);
    try { await api.post(`/public/requests/${token}/cancel`); setError(null); } catch (e) { setError(e.message); }
    await status.reload();
    setBusy(false);
  };
  return (
    <ScanShell>
      <div aria-live="polite"><h1 className="text-3xl">{HEADLINE[r.status]}</h1>{open && <p className="mt-1 text-muted">{state?.call === 'masked' ? 'Your phone should ring in a moment.' : 'This page updates by itself. You can keep it open.'}</p>}</div>
      <div className="mt-5"><Plate value={r.registration_number} /></div>
      <p className="mt-4 rounded-xl bg-paper px-4 py-3 whitespace-pre-line">{r.message}</p>
      {r.owner_reply && <div className="mt-4 rounded-xl bg-navy px-4 py-3 text-white"><p className="text-sm text-mist">Owner’s reply</p><p className="text-lg font-semibold">{r.owner_reply}</p></div>}
      {r.status !== 'cancelled' && (
        <ol className="mt-6">
          {steps.map(([text, at], i) => (
            <li key={text} className="relative flex gap-3.5 pb-5 last:pb-0">
              {i < 3 && <span aria-hidden="true" className={`absolute top-6 left-[11px] h-full w-0.5 ${steps[i + 1][1] ? 'bg-navy' : 'bg-line'}`} />}
              <span className={`relative grid size-6 shrink-0 place-items-center rounded-full ${at ? 'bg-navy text-accent' : 'border-2 border-line bg-white'}`}>{at && <Check className="size-3.5" strokeWidth={3} />}</span>
              <span className={at ? 'font-semibold text-navy' : 'text-muted'}>{text}{at && <span className="block text-sm font-normal text-muted">{dateTime(at)}</span>}</span>
            </li>
          ))}
        </ol>
      )}
      <FormMessage>{error}</FormMessage>
      <div className="mt-7 flex flex-col gap-2.5">
        {open && <Button variant="outline" busy={busy} onClick={cancel}>Cancel request</Button>}
        {state?.back && <Button variant="ghost" to={state.back}>Back to the vehicle</Button>}
      </div>
    </ScanShell>
  );
}
