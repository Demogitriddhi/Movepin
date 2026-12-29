import { Check } from 'lucide-react';
import { PriceBreakdown } from '../../components/PriceBreakdown.jsx';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { Button } from '../../components/ui.jsx';
import { userAuth } from '../../context/AuthContext.jsx';
import { useSite } from '../../context/SiteContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { rupees, term } from '../../lib/format.js';

const INCLUDED = ['A unique QR code for one vehicle', 'A printed card, couriered to you', 'Alerts when someone asks you to move', 'PNG and PDF downloads', 'Switch your code off or replace it'];

export function Pricing() {
  const { brand_name: brand, support_email: support } = useSite();
  const { account } = userAuth.useAuth();
  const plans = useApi('/public/plans');
  useTitle(`Pricing | ${brand}`);
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 md:py-20">
      <h1 className="text-5xl">Pricing</h1>
      <p className="mt-3 max-w-[56ch] text-lg text-muted">Each vehicle has its own subscription and QR code. When you renew, your printed card keeps working.</p>
      <div className="mt-10">
        <Loaded state={plans} rows={2} isEmpty={(d) => !d.items.length} empty={<Empty title="Subscriptions are not on sale yet">You can still create an account and add your vehicles.{support && ` Questions? Write to ${support}.`}</Empty>}>
          {({ items }) => (
            <div className="grid gap-6 md:grid-cols-2">
              {items.map((p) => (
                <article key={p.id} className="flex flex-col overflow-hidden rounded-card border border-line bg-white">
                  <div className="grow p-6 sm:p-8">
                    <h2 className="text-2xl">{p.name}</h2>
                    {p.description && <p className="mt-1 text-muted">{p.description}</p>}
                    <p className="mt-5 flex items-baseline gap-2"><span className="font-display text-5xl font-bold text-navy">{rupees(p.price_paise)}</span><span className="text-muted">{p.gst_paise > 0 && '+ GST, '}per vehicle, per {term(p.duration_days)}</span></p>
                    <PriceBreakdown plan={p} className="mt-4" />
                    <ul className="mt-6 space-y-2.5">{INCLUDED.map((x) => <li key={x} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-good" />{x}</li>)}</ul>
                    <Button className="mt-8 w-full" size="lg" variant="primary" to={account ? '/app/vehicles' : '/register'}>{account ? 'Choose a vehicle' : 'Create an account'}</Button>
                  </div>
                  <div className="kerb h-2" />
                </article>
              ))}
            </div>
          )}
        </Loaded>
      </div>
    </div>
  );
}
