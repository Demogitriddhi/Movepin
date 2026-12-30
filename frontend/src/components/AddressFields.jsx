import { useSite } from '../context/SiteContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { Input, Select, Textarea } from './ui.jsx';

export function ContactFields({ field }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Input label="Mobile number" type="tel" autoComplete="tel-national" inputMode="numeric" placeholder="9876543210" hint="10 digits, without +91. Alerts are sent here. Hidden from people who scan, unless you allow direct calls." {...field('mobile')} />
      <Input label="Alternate mobile number" optional type="tel" inputMode="numeric" {...field('alt_mobile')} />
    </div>
  );
}
export function AddressFields({ field }) {
  const { states } = useSite();
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><Textarea label="Residential address" autoComplete="street-address" maxLength={400} hint="Used only to courier your QR card. It is never public." {...field('address_line')} /></div>
      <Select label="State" options={states} placeholder="Select a state" autoComplete="address-level1" {...field('state')} />
      <Input label="City" autoComplete="address-level2" maxLength={80} {...field('city')} />
      <Input label="Pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} {...field('pincode')} />
    </div>
  );
}

/** A list that comes from the API. `url` is null until the field above it has a value. */
function LocationSelect({ url, label, waiting, error, ...rest }) {
  const list = useApi(url);
  const current = list.url === url;
  const failed = Boolean(url) && current && !list.loading && list.error;
  const ready = Boolean(url) && current && !list.loading && !list.error;
  const what = label.toLowerCase();
  const placeholder = !url ? waiting : ready ? `Select a ${what}` : failed ? 'Not loaded' : 'Loading…';
  const problem = failed ? <>The {what} list could not be loaded. <button type="button" className="underline underline-offset-4" onClick={list.reload}>Try again</button></> : error;
  return <Select label={label} options={ready ? list.data.items.map((o) => ({ value: o.id, label: o.name })) : []} placeholder={placeholder} disabled={!ready} aria-busy={Boolean(url && !ready && !failed) || undefined} error={problem} {...rest} />;
}
/** Registration only: state, then the cities of that state. */
export function RegisterAddressFields({ form }) {
  const { field, set, values } = form;
  const pick = (name, ...below) => ({ ...field(name), onChange: (e) => { set(name, e.target.value); below.forEach((n) => set(n, '')); } });
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><Textarea label="Residential address" autoComplete="street-address" maxLength={400} hint="Used only to courier your QR card. It is never public." {...field('address_line')} /></div>
      <LocationSelect label="State" url="/public/states" {...pick('state_id', 'city_id')} />
      <LocationSelect label="City" waiting="Select a state first" url={values.state_id ? `/public/states/${values.state_id}/cities` : null} {...pick('city_id')} />
      <Input label="Pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} {...field('pincode')} />
    </div>
  );
}
