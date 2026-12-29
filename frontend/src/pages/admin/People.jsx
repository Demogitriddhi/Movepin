import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { AddressFields, ContactFields } from '../../components/AddressFields.jsx';
import { FormMessage, Loaded } from '../../components/feedback.jsx';
import { ListPage, useList, UserLink } from '../../components/ListPage.jsx';
import { Button, Card, Confirm, DataTable, Facts, Input, Modal, PageHeader, Plate, Status } from '../../components/ui.jsx';
import { VehicleForm } from '../../components/VehicleForm.jsx';
import { adminAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { api } from '../../lib/api.js';
import { date, dateTime, label, plate, rupees } from '../../lib/format.js';
import { addressRules, rules } from '../../lib/validate.js';
import { activityText } from './Overview.jsx';

export function AdminUsers() {
  useTitle('Users');
  const list = useList('/admin/users');
  return (
    <>
      <PageHeader title="Users" />
      <ListPage list={list} search="Name, email or mobile" statuses={['active', 'inactive', 'suspended', { value: 'no_subscription', label: 'Never subscribed' }]} emptyText="People appear here when they register." columns={[
        { label: 'Name', render: (u) => <UserLink id={u.id}>{u.full_name}</UserLink> },
        { label: 'Contact', render: (u) => <>{u.email}<span className="block text-sm text-muted">+91 {u.mobile}</span></> },
        { label: 'City', render: (u) => `${u.city}, ${u.state}` },
        { label: 'Vehicles', render: (u) => u.vehicles },
        { label: 'Active subscriptions', render: (u) => u.active_subscriptions },
        { label: 'Status', render: (u) => <Status value={u.status} /> },
        { label: 'Registered', nowrap: true, render: (u) => date(u.created_at) },
      ]} />
    </>
  );
}

export function AdminUser() {
  const { id } = useParams();
  const { can } = adminAuth.useAuth();
  const state = useApi(`/admin/users/${id}`);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(null);
  useTitle('User');
  const setStatus = (status, title, body, action, danger) => setConfirm({ title, body, action, danger, reason: true, onConfirm: async (reason) => { await api.post(`/admin/users/${id}/status`, { status, reason }); state.reload(); } });
  return (
    <Loaded state={state} rows={5}>
      {({ user: u, vehicles, activity, subscription_history: history }) => (
        <>
          <PageHeader title={u.full_name} note={`User ${u.id}, registered ${date(u.created_at)}`}>
            {can('users.write') && <>
              <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
              {u.status === 'active' ? <><Button variant="outline" onClick={() => setStatus('inactive', 'Deactivate this account?', 'They will be signed out and cannot log in. Their QR pages will be hidden.', 'Deactivate')}>Deactivate</Button><Button variant="danger" onClick={() => setStatus('suspended', 'Suspend this account?', 'Use this for abuse or fraud. They will be signed out and their QR pages hidden.', 'Suspend', true)}>Suspend</Button></>
                : <Button variant="primary" onClick={() => setStatus('active', 'Activate this account?', 'They can log in again and their active QR codes will work.', 'Activate')}>Activate</Button>}
            </>}
          </PageHeader>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Card><h2 className="mb-4 text-xl">Profile</h2><Facts items={[['Status', <Status key="s" value={u.status} />], ['Email', `${u.email}${u.email_verified_at ? '' : ' (not confirmed)'}`], ['Mobile', `+91 ${u.mobile}`], u.alt_mobile && ['Alternate', `+91 ${u.alt_mobile}`], ['Address', `${u.address_line}, ${u.city}, ${u.state} ${u.pincode}`], ['Name on scan page', label(u.name_visibility)], ['Calls', { callback: 'Private', direct: 'Direct', off: 'Off' }[u.call_mode]], ['Last login', dateTime(u.last_login_at)]]} /></Card>
            <Card><h2 className="mb-3 text-xl">Activity</h2><ul className="max-h-80 divide-y divide-line overflow-y-auto">{activity.map((a) => <li key={a.id} className="flex justify-between gap-3 py-2"><span className="first-letter:uppercase">{activityText(a)}</span><span className="shrink-0 text-sm text-muted">{dateTime(a.created_at)}</span></li>)}</ul></Card>
          </div>
          <div className="mt-7 mb-3 flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-2xl">Vehicles</h2><div className="flex gap-4 font-semibold underline underline-offset-4">{can('payments.read') && <Link to={`/admin/payments?user_id=${u.id}`}>Payments</Link>}{can('courier.read') && <Link to={`/admin/courier?user_id=${u.id}`}>Courier orders</Link>}</div></div>
          {vehicles.length ? <DataTable rows={vehicles} columns={[{ label: 'Registration', render: (v) => <Plate size="sm" value={v.registration_number} /> }, { label: 'Vehicle', render: (v) => `${v.colour} ${v.brand} ${v.model}` }, { label: 'Status', render: (v) => <Status value={v.deleted_at ? 'removed' : v.status} /> }, { label: 'Subscription', render: (v) => <Status value={v.subscription_status} /> }, { label: 'Expires', nowrap: true, render: (v) => date(v.expires_at) }, { label: 'QR', render: (v) => <Status value={v.qr_status} /> }]} /> : <Card>No vehicles.</Card>}
          <h2 className="mt-7 mb-3 text-2xl">Subscription history</h2>
          {can('payments.read') && (history.payments.length ? <DataTable rows={history.payments} columns={[{ label: 'Date', nowrap: true, render: (p) => date(p.paid_at ?? p.created_at) }, { label: 'Vehicle', render: (p) => <Plate size="sm" value={p.registration_number} /> }, { label: 'Plan', render: (p) => `${p.plan_name}, ${p.purpose}` }, { label: 'Total', nowrap: true, render: (p) => rupees(p.amount_paise) }, { label: 'Payment', render: (p) => <Status value={p.status} /> }, { label: 'Started', nowrap: true, render: (p) => date(p.period_start) }, { label: 'Expires', nowrap: true, render: (p) => date(p.period_end) }, { label: 'Razorpay payment', render: (p) => <span className="text-sm">{p.razorpay_payment_id ?? 'None'}</span> }]} /> : <Card>No payments yet.</Card>)}
          {history.changes.length > 0 && <Card className="mt-4"><h3 className="mb-2 text-lg">Changes</h3><ul className="divide-y divide-line">{history.changes.map((c) => <li key={c.id} className="flex justify-between gap-3 py-2"><span><span className="block first-letter:uppercase">{activityText(c)}</span><span className="text-sm text-muted">{plate(c.registration_number)}</span></span><span className="shrink-0 text-sm text-muted">{dateTime(c.created_at)}</span></li>)}</ul></Card>}
          {editing && <EditUser user={u} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); state.reload(); }} />}
          <Confirm request={confirm} onClose={() => setConfirm(null)} />
        </>
      )}
    </Loaded>
  );
}

function EditUser({ user, onClose, onSaved }) {
  const toast = useToast();
  const keys = ['full_name', 'email', 'mobile', 'alt_mobile', 'address_line', 'state', 'city', 'pincode'];
  const form = useForm(Object.fromEntries(keys.map((k) => [k, user[k] ?? ''])), {
    rules: { full_name: rules.name('Full name'), email: rules.email, mobile: rules.mobile, alt_mobile: rules.otherMobile, ...addressRules },
    submit: async (v) => { await api.patch(`/admin/users/${user.id}`, v); toast('User updated'); onSaved(); },
  });
  return (
    <Modal open wide onClose={onClose} title="Edit user"><form onSubmit={form.onSubmit} noValidate className="space-y-5"><FormMessage>{form.message}</FormMessage>
      <div className="grid gap-5 sm:grid-cols-2"><Input label="Full name" {...form.field('full_name')} /><Input label="Email" type="email" hint="A new address must be confirmed again." {...form.field('email')} /></div>
      <ContactFields field={form.field} /><AddressFields field={form.field} />
      <div className="flex justify-end gap-2.5"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={form.busy}>Save changes</Button></div></form></Modal>
  );
}

export function AdminVehicles() {
  useTitle('Vehicles');
  const { can } = adminAuth.useAuth();
  const toast = useToast();
  const list = useList('/admin/vehicles');
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  return (
    <>
      <PageHeader title="Vehicles" />
      <ListPage list={list} search="Registration, owner, brand or model" statuses={['active', 'inactive', 'removed']} emptyText="Vehicles appear here when owners add them." columns={[
        { label: 'Registration', render: (v) => <Plate size="sm" value={v.registration_number} /> },
        { label: 'Vehicle', render: (v) => <>{v.colour} {v.brand} {v.model}<span className="block text-sm text-muted">{label(v.vehicle_type)}</span></> },
        { label: 'Owner', render: (v) => <UserLink id={v.user_id}>{v.owner_name}</UserLink> },
        { label: 'Status', render: (v) => <Status value={v.deleted_at ? 'removed' : v.status} /> },
        { label: 'Subscription', render: (v) => <Status value={v.subscription_status} /> },
        { label: 'QR', render: (v) => <Status value={v.qr_status} /> },
      ]} actions={can('vehicles.write') ? (v) => !v.deleted_at && <><Button size="sm" variant="outline" onClick={() => setEditing(v)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => { const on = v.status === 'active'; setConfirm({ title: on ? 'Deactivate this vehicle?' : 'Activate this vehicle?', body: on ? 'Its QR page will be hidden and the owner cannot turn it back on.' : 'Its QR page will work again if the subscription is active.', action: on ? 'Deactivate' : 'Activate', danger: on, onConfirm: async () => { await api.post(`/admin/vehicles/${v.id}/status`, { status: on ? 'inactive' : 'active' }); list.reload(); } }); }}>{v.status === 'active' ? 'Deactivate' : 'Activate'}</Button></> : undefined} />
      {editing && <VehicleForm admin vehicle={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast('Vehicle updated'); list.reload(); }} />}
      <Confirm request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
