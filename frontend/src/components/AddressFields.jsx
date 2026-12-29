import { useSite } from '../context/SiteContext.jsx';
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
