import { CircleCheck, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useSite } from '../context/SiteContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { pay } from '../lib/checkout.js';
import { date, plate, rupees, term } from '../lib/format.js';
import { PriceBreakdown } from './PriceBreakdown.jsx';
import { Empty, FormMessage, Loaded, Notice } from './feedback.jsx';
import { subscriptionsChanged } from './QrCounter.jsx';
import { Button, Modal } from './ui.jsx';

export function SubscribeModal({ vehicle, onClose, onPaid }) {
  const site = useSite();
  // The page may have been open since before payments were switched on.
  useEffect(() => { site.reload(); }, []);
  const plans = useApi('/public/plans');
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [atRazorpay, setAtRazorpay] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const renewing = Boolean(vehicle.starts_at);

  const start = async (planId) => {
    setBusy(true);
    setError(null);
    try {
      const payment = await pay({ vehicleId: vehicle.vehicle_id ?? vehicle.id, planId, brand: site.brand_name,
        onOpen: () => flushSync(() => setAtRazorpay(true)), onClose: () => setAtRazorpay(false) });
      if (payment.status === 'paid') { setResult(payment); onPaid(); subscriptionsChanged(); }
      else if (payment.dismissed) setError(payment.status === 'failed' ? payment.error_description ?? 'The payment failed. You can try again.' : 'Payment cancelled. Nothing was activated. If money did leave your account, it will be confirmed automatically.');
      else if (payment.status === 'failed') setError(payment.error_description ?? 'The payment failed. You can try again.');
      else { setResult(payment); onPaid(); subscriptionsChanged(); }
    } catch (e) { setError(e.message); } finally { setBusy(false); setAtRazorpay(false); }
  };

  return (
    <Modal open aside={atRazorpay} onClose={onClose} title={result ? 'Payment' : renewing ? 'Renew subscription' : 'Activate your QR code'}>
      {result ? (
        <div className="space-y-5 text-center">
          {result.status === 'paid' ? <><CircleCheck className="mx-auto size-12 text-good" strokeWidth={1.5} /><p className="text-lg">{plate(vehicle.registration_number)} is covered until <strong>{date(result.period_end)}</strong>.{!renewing && ' Your QR code is ready to download, and your printed card will be couriered to you.'}</p></>
            : <><Clock className="mx-auto size-12 text-warn" strokeWidth={1.5} /><p className="text-lg">Your bank is still confirming the payment. We will activate the QR code as soon as it clears. You do not need to pay again.</p></>}
          <Button className="w-full" variant="primary" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <Loaded state={plans} rows={2} isEmpty={(d) => !d.items.length} empty={<Empty title="Subscriptions are not on sale yet">Please check back soon.</Empty>}>
          {({ items }) => {
            const selected = items.find((p) => p.id === chosen) ?? items[0];
            return (
              <div className="space-y-5">
                <p>For <strong className="text-navy">{plate(vehicle.registration_number)}</strong>.{renewing && vehicle.subscription_status !== 'cancelled' && new Date(vehicle.expires_at) > new Date() && ` The new term is added after ${date(vehicle.expires_at)}.`}</p>
                <div role="radiogroup" aria-label="Plan" className="space-y-2.5">
                  {items.map((p) => (
                    <label key={p.id} className={`flex cursor-pointer items-center gap-4 rounded-xl border-2 p-4 ${selected.id === p.id ? 'border-navy' : 'border-line hover:border-mist'}`}>
                      <input type="radio" name="plan" className="size-4.5 accent-navy" checked={selected.id === p.id} onChange={() => setChosen(p.id)} />
                      <span className="grow"><span className="block font-semibold text-navy">{p.name}</span>{p.description && <span className="text-sm text-muted">{p.description}</span>}</span>
                      <span className="text-right"><span className="block font-display text-2xl font-bold text-navy">{rupees(p.price_paise)}</span><span className="text-sm text-muted">{p.gst_paise > 0 && '+ GST, '}per {term(p.duration_days)}</span></span>
                    </label>
                  ))}
                </div>
                <PriceBreakdown plan={selected} />
                {!site.payments_ready && <Notice>Online payments are not available right now.</Notice>}
                <FormMessage>{error}</FormMessage>
                <Button className="w-full" size="lg" variant="primary" busy={busy} disabled={!site.payments_ready} onClick={() => start(selected.id)}>Pay {rupees(selected.total_paise)}</Button>
              </div>
            );
          }}
        </Loaded>
      )}
    </Modal>
  );
}
