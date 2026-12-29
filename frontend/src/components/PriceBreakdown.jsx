import { percent, plural, rupees } from '../lib/format.js';

/** Base price, GST and total, as calculated by the server. */
export const PriceBreakdown = ({ plan: p, className = '' }) => (
  <dl className={`grid grid-cols-[1fr_auto] gap-y-1.5 rounded-xl bg-paper px-4 py-3 ${className}`}>
    <dt className="text-muted">Subscription, {plural(p.duration_days, 'day')}</dt><dd className="text-right tabular-nums">{rupees(p.price_paise)}</dd>
    {p.gst_paise > 0 && <><dt className="text-muted">GST ({percent(p.gst_rate_bps)})</dt><dd className="text-right tabular-nums">{rupees(p.gst_paise)}</dd></>}
    <dt className="border-t border-line pt-1.5 font-semibold text-navy">Total to pay</dt><dd className="border-t border-line pt-1.5 text-right font-semibold text-navy tabular-nums">{rupees(p.total_paise)}</dd>
  </dl>
);
