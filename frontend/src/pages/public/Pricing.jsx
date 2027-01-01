import { Check } from 'lucide-react';
import { Car } from '../../components/ParkingScene.jsx';
import { PriceBreakdown } from '../../components/PriceBreakdown.jsx';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { Button } from '../../components/ui.jsx';
import { userAuth } from '../../context/AuthContext.jsx';
import { useSite } from '../../context/SiteContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { rupees, term } from '../../lib/format.js';

const INCLUDED = ['A unique QR code for one vehicle', 'A printed card, couriered to you', 'Alerts when someone asks you to move', 'PNG and PDF downloads', 'Switch your code off or replace it'];

/** A parking sign and a parked car on a thin kerb line. */
const Kerbside = () => (
  <svg viewBox="0 0 420 210" className="block w-full max-w-[26rem]" fill="none" aria-hidden="true">
    <path d="M86 80V208" stroke="#a9b8ca" strokeWidth="7" />
    <rect x="36" y="8" width="100" height="100" rx="16" fill="#1c4fa3" /><rect x="42" y="14" width="88" height="88" rx="11" stroke="#fff" strokeWidth="3" />
    <path d="M71 86V31h19a16.5 16.5 0 0 1 0 33H71" stroke="#fff" strokeWidth="11" />
    <path d="M180 208V96M400 208V96" stroke="#a9b8ca" strokeWidth="4" />
    <g transform="translate(290 146) scale(1.15)"><Car fill="#ffd21f"><path d="M59-25h4q3 0 3 6t-3 6h-4zM59 13h4q3 0 3 6t-3 6h-4z" fill="#ffc24a" /></Car></g>
  </svg>
);

/** One plan as a parking ticket. A single plan lies flat with its stub on the right; several stand side by side. */
function Ticket({ plan: p, flat, account }) {
  const notch = 'absolute size-6 rounded-full border border-line bg-paper';
  return (
    <article className={`relative grid rounded-card border border-line bg-white ${flat ? 'md:grid-cols-[1.25fr_1fr]' : 'grid-rows-[1fr_auto]'}`}>
      <div className="p-6 sm:p-9">
        <h2 className="text-2xl">{p.name}</h2>
        {p.description && <p className="mt-1 text-muted">{p.description}</p>}
        <p className="mt-6 font-display text-[clamp(3.75rem,9vw,5.5rem)] leading-none font-bold text-navy">{rupees(p.price_paise)}</p>
        <p className="mt-2 text-lg text-muted">{p.gst_paise > 0 && '+ GST, '}per vehicle, per {term(p.duration_days)}</p>
        <PriceBreakdown plan={p} className="mt-7" />
      </div>
      <div className={`relative flex flex-col border-t-2 border-dashed border-mist p-6 sm:p-9 ${flat ? 'md:border-t-0 md:border-l-2' : ''}`}>
        <span aria-hidden="true" className={`${notch} -top-[13px] -left-[13px] [clip-path:inset(0_0_0_50%)] ${flat ? 'md:[clip-path:inset(50%_0_0_0)]' : ''}`} />
        <span aria-hidden="true" className={`${notch} -top-[13px] -right-[13px] [clip-path:inset(0_50%_0_0)] ${flat ? 'md:top-auto md:right-auto md:-bottom-[13px] md:-left-[13px] md:[clip-path:inset(0_0_50%_0)]' : ''}`} />
        <ul className="space-y-3.5 text-base">{INCLUDED.map((x) => <li key={x} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-good" strokeWidth={2.5} aria-hidden="true" />{x}</li>)}</ul>
        <div className="mt-auto pt-8"><Button className="w-full" size="lg" variant="primary" to={account ? '/dashboard/vehicles' : '/register'}>{account ? 'Choose a vehicle' : 'Create an account'}</Button></div>
      </div>
    </article>
  );
}

export function Pricing() {
  const { brand_name: brand, support_email: support } = useSite();
  const { account } = userAuth.useAuth();
  const plans = useApi('/public/plans');
  useTitle(`Pricing | ${brand}`);
  return (
    <>
      <section className="border-b-2 border-navy bg-white">
        <div className="mx-auto grid max-w-5xl items-end gap-x-10 gap-y-8 px-4 pt-12 sm:px-6 md:grid-cols-[1.2fr_1fr] md:pt-14">
          <div className="md:self-center md:pb-12">
            <h1 className="text-[clamp(3rem,7vw,4.5rem)] leading-none">Pricing</h1>
            <p className="mt-4 max-w-[46ch] text-lg text-muted">Each vehicle has its own subscription and QR code. When you renew, your printed card keeps working.</p>
          </div>
          <Kerbside />
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 md:py-16">
        <Loaded state={plans} rows={2} isEmpty={(d) => !d.items.length} empty={<Empty title="Subscriptions are not on sale yet">You can still create an account and add your vehicles.{support && ` Questions? Write to ${support}.`}</Empty>}>
          {({ items }) => (
            <div className={`grid gap-6 ${items.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {items.map((p) => <Ticket key={p.id} plan={p} flat={items.length === 1} account={account} />)}
            </div>
          )}
        </Loaded>
      </section>
    </>
  );
}
