import { Link } from 'react-router';
import { useSite } from '../context/SiteContext.jsx';
import { SAMPLE_QR } from './sampleQr.js';

export function Logo({ dark, to = '/' }) {
  const { brand_name: brand } = useSite();
  return (
    <Link to={to} className={`inline-flex items-center gap-2.5 font-display text-xl font-bold ${dark ? 'text-white' : 'text-navy'}`}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true"><rect width="32" height="32" rx="8" fill={dark ? '#ffd21f' : '#0B1626'} /><path d="M9 25V7h8.5a6 6 0 0 1 0 12H13" fill="none" stroke={dark ? '#0B1626' : '#ffd21f'} strokeWidth="4" /><circle cx="24" cy="24" r="3" fill={dark ? '#0B1626' : '#ffd21f'} /></svg>
      {brand}
    </Link>
  );
}

/** The printed card, matching the PDF. Shows a sample code unless given an image. */
export function QrCard({ image, unavailable, reference = 'PN-SAMP-LE00' }) {
  const { brand_name: brand } = useSite();
  return (
    <div className="flex w-full max-w-[19rem] flex-col self-start overflow-hidden rounded-2xl bg-navy text-white ring-1 ring-white/15">
      <div className="px-6 pt-5">
        <p className="font-display text-sm font-semibold text-accent">{brand}</p>
        <p className="mt-1 font-display text-[1.95rem] leading-none font-bold">Am I in your way?</p>
        <p className="mt-2 text-sm leading-snug text-mist">Scan to send me a message. You do not need an app or an account.</p>
      </div>
      <div className="mx-auto mt-4 w-[70%] rounded-xl bg-white p-3.5">
        {unavailable ? <p className="grid aspect-square place-items-center text-center text-sm text-muted">{unavailable}</p> : image ? <img src={image} crossOrigin="use-credentials" alt={`QR code ${reference}`} className="w-full" /> : <svg viewBox={`0 0 ${SAMPLE_QR.size} ${SAMPLE_QR.size}`} shapeRendering="crispEdges" role="img" aria-label="Sample QR code" className="w-full"><path d={SAMPLE_QR.path} fill="#0B1626" /></svg>}
      </div>
      <p className="mt-3.5 text-center font-display font-bold tracking-widest text-accent">{reference}</p>
      <div className="kerb mt-4 h-6" />
    </div>
  );
}
