import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useApi } from '../hooks/useApi.js';
import { label } from '../lib/format.js';
import { Empty, Loaded } from './feedback.jsx';
import { Button, DataTable, Input, Pagination, Select } from './ui.jsx';

/** Search, filters, table and paging for admin lists. The state lives in the URL, so it can be shared. */
export function useList(url, prefix = '') {
  const [params, setParams] = useSearchParams();
  const names = ['q', 'status', 'from', 'to', 'page', 'user_id'];
  const values = Object.fromEntries(names.map((n) => [n, params.get(prefix + n) ?? '']));
  const query = new URLSearchParams(Object.entries(values).filter(([, v]) => v));
  const state = useApi(`${url}?${query}`);
  const set = (changes) => setParams((old) => {
    const next = new URLSearchParams(old);
    for (const [k, v] of Object.entries({ page: '', ...changes })) { if (v) next.set(prefix + k, v); else next.delete(prefix + k); }
    return next;
  }, { replace: true });
  return { ...state, values, set };
}

export function ListPage({ list, columns, actions, statuses, search, dates = true, emptyText = 'Nothing matches these filters.', toolbar }) {
  const { values, set } = list;
  const [q, setQ] = useState(values.q);
  useEffect(() => {
    if (q === values.q) return undefined;
    const timer = setTimeout(() => set({ q: q.trim() }), 350);
    return () => clearTimeout(timer);
  });
  const filtered = ['q', 'status', 'from', 'to', 'user_id'].some((k) => values[k]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {search && <div className="relative min-w-0 grow basis-64"><Search className="pointer-events-none absolute top-3 left-3.5 z-10 size-5 text-muted" /><Input type="search" aria-label={search} placeholder={search} className="pl-11" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
        {statuses && <div className="grow basis-40 sm:grow-0"><Select aria-label="Status" value={values.status} onChange={(e) => set({ status: e.target.value })} options={[{ value: '', label: 'Any status' }, ...statuses.map((s) => (typeof s === 'string' ? { value: s, label: label(s) } : s))]} /></div>}
        {dates && <><label className="grow basis-32 text-sm text-muted sm:grow-0">From<input type="date" className="control mt-0.5" value={values.from} max={values.to || undefined} onChange={(e) => set({ from: e.target.value })} /></label><label className="grow basis-32 text-sm text-muted sm:grow-0">To<input type="date" className="control mt-0.5" value={values.to} min={values.from || undefined} onChange={(e) => set({ to: e.target.value })} /></label></>}
        {filtered && <Button variant="ghost" onClick={() => { setQ(''); set({ q: '', status: '', from: '', to: '', user_id: '' }); }}>Clear</Button>}
        {toolbar}
      </div>
      <Loaded state={list} rows={6} isEmpty={(d) => !d.total} empty={<Empty title={filtered ? 'No matches' : 'Nothing here yet'}>{filtered ? 'Try a different search or clear the filters.' : emptyText}</Empty>}>
        {(d) => <div className={list.loading ? 'opacity-60 transition-opacity' : ''}><DataTable rows={d.items} columns={columns} actions={actions} /><Pagination {...d} onPage={(page) => set({ page: String(page) })} /></div>}
      </Loaded>
    </>
  );
}
export const UserLink = ({ id, children }) => <Link className="font-medium text-navy underline decoration-mist underline-offset-4 hover:decoration-navy" to={`/admin/users/${id}`}>{children}</Link>;
