import { QrCard } from './brand.jsx';

const Blank = ({ className }) => <span className={`block h-3 rounded-full bg-line ${className}`} />;

/** The envelope the card arrives in, addressed while the person types. It closes over the card as the details are filled. Decorative. */
export function CourierEnvelope({ values, className = '' }) {
  const { full_name: name, address_line: address, city_id: city, pincode } = values;
  const filled = [name, address, city, pincode.length === 6].filter(Boolean).length;
  return (
    <div aria-hidden="true" style={{ paddingTop: `${11 - filled * 2.05}rem` }} className={`relative w-full max-w-sm transition-[padding] duration-700 ease-out ${className}`}>
      <div className="absolute inset-x-0 top-0 bottom-8 flex justify-center overflow-hidden">
        <div className="w-60"><QrCard /></div>
      </div>
      <div className="relative overflow-hidden rounded-xl border-2 border-navy bg-white shadow-[0_18px_40px_rgb(11_22_38/0.14)]">
        <div className="p-5 pb-6">
          <div className="flex items-start justify-between gap-4">
            <p className="font-display text-lg font-bold text-navy">To</p>
            <svg viewBox="0 0 48 56" className="w-11 shrink-0"><rect x="2" y="2" width="44" height="52" fill="#c6ff2e" stroke="#0b1626" strokeWidth="3" strokeDasharray="4 3" /><path d="M17 42V15h8a8.5 8.5 0 0 1 0 17h-8" fill="none" stroke="#0b1626" strokeWidth="6" /></svg>
          </div>
          <div className="-mt-4 min-h-24 max-w-[78%] text-base">
            {name ? <p className="truncate font-semibold text-navy">{name}</p> : <Blank className="mt-2 w-32" />}
            {address ? <p className="mt-1 line-clamp-3 break-words">{address}</p> : <><Blank className="mt-3.5 w-48 max-w-full" /><Blank className="mt-3 w-36" /></>}
          </div>
          <div className="mt-4 flex items-center gap-1.5">
            <span className="mr-2 text-muted">PIN</span>
            {Array.from({ length: 6 }, (_, i) => <span key={i} className="grid h-9 w-8 min-w-0 shrink place-items-center rounded border-2 border-navy font-display text-lg font-bold text-navy">{pincode[i]}</span>)}
          </div>
        </div>
        <div className="kerb h-2.5" />
      </div>
    </div>
  );
}
