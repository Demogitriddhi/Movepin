import { ChevronLeft, ChevronRight, Eye, EyeOff, LoaderCircle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { label as labelOf, plate } from '../lib/format.js';

const VARIANTS = {
  primary: 'bg-accent text-navy hover:bg-accent-deep',
  dark: 'bg-navy text-white hover:bg-navy-3',
  outline: 'border border-line bg-white text-navy hover:border-navy',
  ghost: 'text-navy hover:bg-navy/6',
  danger: 'bg-bad text-white hover:bg-[#931b15]',
  onDark: 'border border-white/25 text-white hover:border-white/60',
};
const SIZES = { md: 'min-h-11 px-4.5 py-2.5', sm: 'min-h-9 px-3 py-1.5 text-sm', lg: 'min-h-13 px-6 py-3.5 text-lg' };

export function Button({ variant = 'dark', size = 'md', to, href, busy, icon: Icon, className = '', children, disabled, ...rest }) {
  const classes = `inline-flex items-center justify-center gap-2 rounded-xl text-center font-semibold transition-colors duration-150 disabled:opacity-55 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
  const content = <>{busy ? <LoaderCircle className="size-4.5 shrink-0 animate-spin" /> : Icon && <Icon className="size-4.5 shrink-0" />}{children}</>;
  if (to) return <Link to={to} className={classes} {...rest}>{content}</Link>;
  if (href) return <a href={href} className={classes} {...rest}>{content}</a>;
  return <button type="button" className={classes} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>{content}</button>;
}

export function Field({ label, hint, error, id, optional, required, children }) {
  return (
    <div>
      {label && <label htmlFor={id} className="mb-1.5 block font-semibold text-navy">{label}{required ? <span aria-hidden="true" className="text-bad"> *</span> : optional && <span className="font-normal text-muted"> (optional)</span>}</label>}
      {children}
      {error ? <p id={`${id}-note`} className="mt-1.5 text-sm font-medium text-bad">{error}</p> : hint && <p id={`${id}-note`} className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  );
}
const aria = ({ id, error, hint }) => ({ 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-note` : undefined });

export function Input({ label, hint, error, optional, className = '', type = 'text', ...rest }) {
  const [shown, setShown] = useState(false);
  const secret = type === 'password';
  return (
    <Field {...{ label, hint, error, optional, id: rest.id, required: rest.required }}>
      <div className="relative">
        <input type={secret && shown ? 'text' : type} className={`control ${secret ? 'pr-12' : ''} ${className}`} {...aria({ id: rest.id, error, hint })} {...rest} />
        {secret && <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-navy">{shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>}
      </div>
    </Field>
  );
}
export function Textarea({ label, hint, error, optional, rows = 3, ...rest }) {
  return <Field {...{ label, hint, error, optional, id: rest.id, required: rest.required }}><textarea rows={rows} className="control" {...aria({ id: rest.id, error, hint })} {...rest} /></Field>;
}
export function Select({ label, hint, error, optional, options, placeholder, ...rest }) {
  return (
    <Field {...{ label, hint, error, optional, id: rest.id, required: rest.required }}>
      <select className="control" {...aria({ id: rest.id, error, hint })} {...rest}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </Field>
  );
}
export function Switch({ checked, onChange, label, hint, disabled }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span><span className="font-semibold text-navy">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
      <span className="relative mt-0.5 shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="block h-7 w-12 rounded-full bg-mist transition-colors peer-checked:bg-navy peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-navy" />
        <span className="absolute top-1 left-1 size-5 rounded-full bg-white transition-transform peer-checked:translate-x-5 peer-checked:bg-accent" />
      </span>
    </label>
  );
}

export const Card = ({ className = '', children, as: Tag = 'section', ...rest }) => <Tag className={`rounded-card border border-line bg-white p-5 sm:p-6 ${className}`} {...rest}>{children}</Tag>;

export function PageHeader({ title, children, note }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0"><h1 className="text-3xl sm:text-[2.1rem]">{title}</h1>{note && <p className="mt-1 max-w-[65ch] text-muted">{note}</p>}</div>
      {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
    </header>
  );
}

const TONES = {
  good: ['active', 'paid', 'delivered', 'resolved', 'sent', 'shown', 'processed'],
  warn: ['pending', 'processing', 'printed', 'dispatched', 'in_transit', 'notified', 'acknowledged', 'refund_pending', 'partially_refunded', 'queued', 'sending'],
  bad: ['failed', 'suspended', 'expired', 'returned'],
};
const TONE_CLASS = { good: 'bg-good-bg text-good', warn: 'bg-warn-bg text-warn', bad: 'bg-bad-bg text-bad', none: 'bg-paper text-muted' };
export function Status({ value, children }) {
  if (!value) return <span className="text-muted">None</span>;
  const tone = Object.keys(TONES).find((t) => TONES[t].includes(value)) ?? 'none';
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${TONE_CLASS[tone]}`}><span className="size-1.5 rounded-full bg-current" />{children ?? labelOf(value)}</span>;
}

/** The registration number, drawn as an Indian number plate. */
export function Plate({ value, size = 'md' }) {
  const s = { sm: 'text-[15px] rounded-[5px]', md: 'text-lg rounded-md', lg: 'text-[clamp(1.7rem,9vw,2.6rem)] rounded-lg' }[size];
  return (
    <span className={`inline-flex items-stretch overflow-hidden border-2 border-navy bg-white font-display leading-none font-bold tracking-wide whitespace-nowrap text-navy ${s}`}>
      <span aria-hidden="true" className="flex w-[2.1em] items-end justify-center bg-[#1c4fa3] pb-[0.25em] text-[0.42em] font-semibold tracking-normal text-white">IND</span>
      <span className="px-[0.45em] pt-[0.26em] pb-[0.3em]">{plate(value)}</span>
    </span>
  );
}

/** `aside` hides the window but keeps its state. A modal dialog covers and blocks everything else on the page, including Razorpay's window. */
export function Modal({ open, aside = false, onClose, title, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || aside || !dialog) return undefined;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; dialog.close(); };
  }, [open, aside]);
  if (!open) return null;
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-card bg-white p-0 text-ink shadow-2xl backdrop:bg-navy/60 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-paper hover:text-navy"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Confirmation, optionally with a required reason that is written to the audit log. */
export function Confirm({ request, onClose }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(''); setError(null); }, [request]);
  if (!request) return null;
  const submit = async (e) => {
    e.preventDefault();
    if (request.reason && reason.trim().length < 3) { setError('Give a short reason'); return; }
    setBusy(true);
    try { await request.onConfirm(reason.trim()); onClose(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={request.title}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p>{request.body}</p>
        {request.reason && <Textarea required id="confirm-reason" label="Reason" hint="Saved in the activity log." rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}
        {error && <p role="alert" className="font-medium text-bad">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2.5">
          <Button variant="outline" onClick={onClose}>{request.cancelLabel ?? 'Keep as is'}</Button>
          <Button type="submit" variant={request.danger ? 'danger' : 'dark'} busy={busy}>{request.action}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function Pagination({ page, pages, total, onPage }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      <p className="text-sm text-muted">Page {page} of {pages}, {total} in total</p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next<ChevronRight className="size-4.5" /></Button>
      </div>
    </nav>
  );
}

/** A table on wide screens; the same rows as labelled cards on phones. */
export function DataTable({ columns, rows, rowKey = 'id', actions }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-white">
      <table className="block w-full text-left md:table">
        <thead className="hidden border-b border-line md:table-header-group"><tr>{columns.map((c) => <th key={c.label} scope="col" className="px-4 py-3 text-sm font-semibold whitespace-nowrap text-muted">{c.label}</th>)}{actions && <th className="px-4 py-3"><span className="sr-only">Actions</span></th>}</tr></thead>
        <tbody className="block divide-y divide-line md:table-row-group">
          {rows.map((row) => (
            <tr key={row[rowKey]} className="block px-4 py-3 transition-colors hover:bg-paper/60 md:table-row md:p-0">
              {columns.map((c) => (
                <td key={c.label} className="flex items-baseline justify-between gap-4 py-1 text-right md:table-cell md:px-4 md:py-3 md:text-left md:align-middle">
                  <span className="shrink-0 text-sm text-muted md:hidden">{c.label}</span><span className={`min-w-0 break-words ${c.nowrap ? 'whitespace-nowrap' : ''}`}>{c.render(row)}</span>
                </td>
              ))}
              {actions && <td className="flex flex-wrap justify-end gap-2 pt-2 md:table-cell md:px-4 md:py-3 md:text-right md:whitespace-nowrap"><span className="inline-flex flex-wrap justify-end gap-2">{actions(row)}</span></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Facts = ({ items }) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5">
    {items.filter(Boolean).map(([term, value]) => <div key={term} className="contents"><dt className="text-muted">{term}</dt><dd className="min-w-0 text-right font-medium break-words text-navy sm:text-left">{value}</dd></div>)}
  </dl>
);
