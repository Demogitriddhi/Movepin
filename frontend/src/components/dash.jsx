// Pieces used only by the owner dashboard. The admin panel keeps the plainer ones in ui.jsx.
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { date } from '../lib/format.js';

export function Top({ title, note, children }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 lg:mb-9">
      <div className="min-w-0"><h1 className="text-[2.1rem] leading-none sm:text-[2.6rem]">{title}</h1>{note && <p className="mt-2.5 max-w-[60ch] text-muted">{note}</p>}</div>
      {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
    </header>
  );
}

export const Panel = ({ as: Tag = 'section', className = '', children, ...rest }) => <Tag className={`rounded-3xl bg-white p-5 sm:p-7 ${className}`} {...rest}>{children}</Tag>;

/** A panel heading with an optional link to the full list, or anything else on the right. */
export function PanelHead({ title, to, more, children }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 className="text-xl">{title}</h2>
      {to ? <Link to={to} className="group inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-navy hover:underline hover:underline-offset-4">{more}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></Link> : children}
    </div>
  );
}

/** How much of a paid term is left: the filled part is time remaining. */
export function TermBar({ from, to }) {
  const total = new Date(to) - new Date(from);
  const left = total > 0 ? Math.min(100, Math.max(0, ((new Date(to) - Date.now()) / total) * 100)) : 0;
  return <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-tint"><div className="h-full rounded-full bg-accent-deep" style={{ width: `${left}%` }} /></div>;
}

/** Splits a list that is already in date order into runs that share a heading. */
export function groupBy(items, heading) {
  const groups = [];
  for (const item of items) {
    const key = heading(item);
    if (groups.at(-1)?.key === key) groups.at(-1).items.push(item); else groups.push({ key, items: [item] });
  }
  return groups;
}
export function day(value) {
  const text = date(value);
  if (text === date(Date.now())) return 'Today';
  return text === date(Date.now() - 86_400_000) ? 'Yesterday' : text;
}

/** One choice from a few, each with its own explanation. */
export function Choices({ legend, name, value, onChange, options, error }) {
  return (
    <fieldset><legend className="mb-2.5 font-semibold text-navy">{legend}</legend>
      <div className="grid gap-2">{options.map((o) => (
        <label key={o.value} className={`flex cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy ${value === o.value ? 'bg-tint text-navy ring-2 ring-accent' : 'bg-paper text-navy hover:bg-tint/60'}`}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
          <span aria-hidden="true" className={`mt-1 grid size-4 shrink-0 place-items-center rounded-full border-2 ${value === o.value ? 'border-strong' : 'border-muted'}`}>{value === o.value && <span className="size-1.5 rounded-full bg-strong" />}</span>
          <span><span className="font-semibold">{o.label}</span>{o.hint && <span className={`block text-sm ${value === o.value ? 'text-muted' : 'text-muted'}`}>{o.hint}</span>}</span>
        </label>))}</div>
      {error && <p className="mt-1.5 text-sm font-medium text-bad">{error}</p>}
    </fieldset>
  );
}
