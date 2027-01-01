import { Download } from 'lucide-react';
import { useState } from 'react';
import { Empty, Loaded, Notice } from '../../components/feedback.jsx';
import { Button, PageHeader } from '../../components/ui.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { download } from '../../lib/api.js';
import { label, number } from '../../lib/format.js';

const REPORTS = [['users', 'Users'], ['vehicles', 'Vehicles'], ['subscriptions', 'Subscriptions'], ['revenue', 'Revenue', 'payments.read'], ['courier', 'Courier', 'courier.read']];

export function AdminReports() {
  useTitle('Reports');
  const { can } = adminAuth.useAuth();
  const { run, busy } = useAction();
  const [name, setName] = useState('users');
  const [range, setRange] = useState({ from: '', to: '' });
  const url = `/admin/reports/${name}?from=${range.from}&to=${range.to}`;
  const loaded = useApi(url);
  const state = loaded.url === url ? loaded : { ...loaded, data: null, error: null };
  const save = (format) => run(format, () => download(`/admin/reports/${name}`, { ...range, format }), 'Report downloaded');
  return (
    <>
      <PageHeader title="Reports" note="The preview shows the first 50 rows. Exports include up to 50,000."><Button variant="outline" icon={Download} busy={busy === 'csv'} onClick={() => save('csv')}>CSV</Button><Button variant="primary" icon={Download} busy={busy === 'xlsx'} onClick={() => save('xlsx')}>Excel</Button></PageHeader>
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div role="tablist" className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">{REPORTS.filter(([, , p]) => !p || can(p)).map(([key, text]) => <button key={key} role="tab" aria-selected={name === key} onClick={() => setName(key)} className={`min-h-10 rounded-lg px-4 font-semibold ${name === key ? 'bg-accent text-on-accent' : 'text-navy hover:bg-paper'}`}>{text}</button>)}</div>
        {['from', 'to'].map((k) => <label key={k} className="text-sm text-muted">{label(k)}<input type="date" className="control mt-0.5" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} /></label>)}
      </div>
      <Loaded state={state} isEmpty={(d) => !d.rows.length} empty={<Empty title="No records in this period">Choose other dates to see more.</Empty>}>
        {(d) => <>{d.truncated && <div className="mb-3"><Notice>Showing the first {number(d.rows.length)} rows. Export to see the rest.</Notice></div>}
          <div tabIndex={0} role="region" aria-label="Report preview" className="overflow-x-auto rounded-card border border-line bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-line"><tr>{d.columns.map((c) => <th key={c.title} className={`px-3.5 py-3 font-semibold whitespace-nowrap text-muted ${c.numeric ? 'text-right' : ''}`}>{c.title}</th>)}</tr></thead><tbody className="divide-y divide-line">{d.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={`px-3.5 py-2.5 whitespace-nowrap ${d.columns[j].numeric ? 'text-right tabular-nums' : ''}`}>{String(v)}</td>)}</tr>)}</tbody></table></div></>}
      </Loaded>
    </>
  );
}
