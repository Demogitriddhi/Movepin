import { ChevronDown, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useApi } from '../hooks/useApi.js';
import { plural } from '../lib/format.js';
import { Plate } from './ui.jsx';

/** Sent after a payment or a cancellation, so the counter follows at once. */
export const subscriptionsChanged = () => window.dispatchEvent(new Event('subscriptions-changed'));

const two = (n) => String(n).padStart(2, '0');

/** Bottom right of the owner dashboard: a live countdown for the paid QR code that ends first. Nothing shows until one is bought. */
export function QrCounter() {
  const { data, reload } = useApi('/subscriptions', { every: 60_000 });
  const { pathname } = useLocation();
  const [now, setNow] = useState(Date.now);
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 64rem)').matches);
  useEffect(() => { reload(); }, [pathname, reload]);
  useEffect(() => {
    window.addEventListener('subscriptions-changed', reload);
    return () => window.removeEventListener('subscriptions-changed', reload);
  }, [reload]);
  const live = (data?.items ?? []).filter((s) => s.status === 'active' && new Date(s.expires_at) > now).sort((a, b) => new Date(a.expires_at) - new Date(b.expires_at));
  const running = live.length > 0;
  useEffect(() => {
    if (!running) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  if (!running) return null;

  const [next] = live;
  const seconds = Math.floor((new Date(next.expires_at) - now) / 1000);
  const [days, hours, minutes, secs] = [Math.floor(seconds / 86_400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
  const place = 'fixed right-4 bottom-20 z-30 bg-tint text-navy ring-1 ring-accent shadow-xl shadow-strong/15 lg:right-6 lg:bottom-6';
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={`QR code time left: ${plural(days, 'day')}. Show the countdown`} className={`${place} flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold tabular-nums`}>
        <Timer className="size-5 text-strong" />{days}d {two(hours)}:{two(minutes)}:{two(secs)}
      </button>
    );
  }
  return (
    <section aria-label="QR code time left" className={`${place} w-72 rounded-3xl p-4`}>
      <div className="flex items-center justify-between gap-3"><p className="font-semibold">QR code time left</p>
        <button type="button" onClick={() => setOpen(false)} aria-label="Make the countdown smaller" className="-my-2 -mr-2 grid size-10 place-items-center rounded-xl text-muted hover:text-navy"><ChevronDown className="size-5" /></button></div>
      <div role="timer" className="mt-3 grid grid-cols-4 gap-2 text-center">
        {[[days, 'days'], [two(hours), 'hours'], [two(minutes), 'min'], [two(secs), 'sec']].map(([value, unit]) => <div key={unit} className="rounded-xl bg-white py-2"><span className="block font-display text-2xl leading-none font-bold text-strong tabular-nums">{value}</span><span className="text-xs text-muted">{unit}</span></div>)}
      </div>
      <div className="mt-3.5 flex items-center justify-between gap-3"><Plate size="sm" value={next.registration_number} />
        <Link to="/dashboard/subscriptions" className="text-sm font-semibold underline underline-offset-4">{live.length > 1 ? `${live.length - 1} more` : 'Details'}</Link></div>
    </section>
  );
}
