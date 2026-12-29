import { CircleAlert, LoaderCircle, RotateCw } from 'lucide-react';
import { Button } from './ui.jsx';

export const PageLoader = () => <div role="status" className="grid min-h-[50vh] place-items-center text-muted"><LoaderCircle className="size-7 animate-spin" /><span className="sr-only">Loading</span></div>;
export const Skeleton = ({ rows = 4 }) => <div role="status" className="space-y-3"><span className="sr-only">Loading</span>{Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-card bg-line/60" />)}</div>;

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="rounded-card border border-dashed border-mist bg-white px-6 py-12 text-center">
      {Icon && <Icon className="mx-auto mb-3 size-8 text-muted" strokeWidth={1.6} />}
      <h2 className="text-xl">{title}</h2>
      {children && <p className="mx-auto mt-1.5 max-w-[48ch] text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function LoadError({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-card border border-line bg-white px-6 py-10 text-center">
      <CircleAlert className="mx-auto mb-3 size-8 text-bad" strokeWidth={1.6} />
      <p className="font-semibold text-navy">{error.message}</p>
      {onRetry && <Button className="mt-4" variant="outline" icon={RotateCw} onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export const FormMessage = ({ children }) => (children ? <p role="alert" className="rounded-xl bg-bad-bg px-4 py-3 font-medium text-bad">{children}</p> : null);
export const Notice = ({ children, tone = 'warn' }) => <div className={`rounded-xl px-4 py-3 ${tone === 'good' ? 'bg-good-bg text-good' : 'bg-warn-bg text-warn'}`}>{children}</div>;

/** Loading, error, empty and ready states for anything loaded with useApi. */
export function Loaded({ state, isEmpty, empty, rows, children }) {
  if (state.error && !state.data) return <LoadError error={state.error} onRetry={state.reload} />;
  if (!state.data) return <Skeleton rows={rows} />;
  if (isEmpty?.(state.data)) return empty;
  return children(state.data);
}
