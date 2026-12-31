import { CarFront, Pencil, Plus, Power, QrCode, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Empty, Loaded } from '../../components/feedback.jsx';
import { SubscribeModal } from '../../components/SubscribeModal.jsx';
import { Button, Card, Confirm, Facts, PageHeader, Plate, Status } from '../../components/ui.jsx';
import { VehicleForm } from '../../components/VehicleForm.jsx';
import { useAction, useToast } from '../../context/ToastContext.jsx';
import { useApi, useTitle } from '../../hooks/useApi.js';
import { api, API_URL } from '../../lib/api.js';
import { covered, date, label, plate } from '../../lib/format.js';

const Photo = ({ v, className }) => (v.has_image ? <img src={`${API_URL}/vehicles/${v.id}/image?v=${new Date(v.updated_at).getTime()}`} crossOrigin="use-credentials" alt={`${v.brand} ${v.model}`} className={`object-cover ${className}`} /> : <div className={`grid place-items-center bg-paper text-mist ${className}`}><CarFront className="size-12" strokeWidth={1.2} /></div>);

function useSaved(after) {
  const toast = useToast();
  return (text) => (vehicle, imageError) => { toast(imageError ? `${text}, but the image was not: ${imageError}` : text, imageError ? 'bad' : 'good'); after(vehicle); };
}

export function Vehicles() {
  useTitle('My vehicles');
  const state = useApi('/vehicles');
  const [params, setParams] = useSearchParams();
  const [paying, setPaying] = useState(null);
  const adding = params.has('add');
  const saved = useSaved((v) => { setParams({}); state.reload(); setPaying(v); });
  return (
    <>
      <PageHeader title="My vehicles" note="Each vehicle has its own subscription and QR code."><Button variant="primary" icon={Plus} onClick={() => setParams({ add: 1 })}>Add vehicle</Button></PageHeader>
      <Loaded state={state} isEmpty={(d) => !d.items.length} empty={<Empty icon={CarFront} title="No vehicles yet">Add a bike, car, truck or any other vehicle.</Empty>}>
        {({ items }) => (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((v) => (
              <article key={v.id} className="flex flex-col overflow-hidden rounded-card border border-line bg-white transition-shadow hover:shadow-lg hover:shadow-navy/8">
                <Photo v={v} className="h-36 w-full" />
                <div className="flex grow flex-col p-5">
                  <div><Plate value={v.registration_number} /></div>
                  <p className="mt-2.5 font-semibold text-navy">{v.colour} {v.brand} {v.model}</p>
                  <p className="text-sm text-muted">{label(v.vehicle_type)}{covered(v) ? `, covered until ${date(v.expires_at)}` : v.starts_at && v.subscription_status === 'expired' && `, expired on ${date(v.expires_at)}`}</p>
                  <div className="mt-3 mb-5 flex flex-wrap gap-2">{v.status === 'inactive' && <Status value="inactive">Vehicle off</Status>}{v.qr_id ? <Status value={v.qr_status}>QR {label(v.qr_status).toLowerCase()}</Status> : <Status value="none">No QR code</Status>}</div>
                  <div className="mt-auto flex gap-2.5">{!covered(v) && v.subscription_status !== 'suspended' && <Button className="grow" size="sm" variant="primary" onClick={() => setPaying(v)}>{v.starts_at ? 'Renew' : 'Subscribe'}</Button>}<Button className="grow" size="sm" variant="outline" to={`/app/vehicles/${v.id}`}>Manage</Button></div>
                </div>
              </article>
            ))}
          </div>
        )}
      </Loaded>
      {adding && <VehicleForm onClose={() => setParams({})} onSaved={saved('Vehicle added')} />}
      {paying && <SubscribeModal vehicle={paying} onClose={() => setPaying(null)} onPaid={state.reload} />}
    </>
  );
}

export function VehicleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const state = useApi(`/vehicles/${id}`);
  const { run, busy } = useAction();
  const [dialog, setDialog] = useState(null);
  const saved = useSaved(() => { setDialog(null); state.reload(); });
  useTitle('Vehicle');
  const done = () => state.reload();
  return (
    <Loaded state={state}>
      {({ vehicle: v }) => (
        <>
          <PageHeader title={plate(v.registration_number)} note={`${v.colour} ${v.brand} ${v.model}`}><Button variant="outline" icon={Pencil} onClick={() => setDialog('edit')}>Edit</Button></PageHeader>
          <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
            <Card className="!p-0 overflow-hidden"><Photo v={v} className="h-60 w-full" />
              <div className="p-5 sm:p-6"><Facts items={[['Type', label(v.vehicle_type)], ['Registration', plate(v.registration_number)], ['Brand', v.brand], ['Model', v.model], ['Colour', v.colour], ['Added', date(v.created_at)]]} />
                {Boolean(v.has_image) && <Button className="mt-4" size="sm" variant="outline" busy={busy === 'image'} onClick={async () => { await run('image', () => api.del(`/vehicles/${v.id}/image`), 'Image removed'); done(); }}>Remove image</Button>}</div>
            </Card>
            <div className="space-y-6">
              <Card><div className="mb-4 flex items-center justify-between"><h2 className="text-xl">Subscription</h2><Status value={v.subscription_status ?? 'none'}>{v.subscription_status ? undefined : 'Not started'}</Status></div>
                {v.starts_at && <Facts items={[['Started', date(v.starts_at)], [covered(v) ? 'Runs until' : 'Ended', date(v.expires_at)]]} />}
                {v.subscription_status === 'suspended' ? <p className="text-muted">Suspended by our team. Please contact support.</p> : <Button className="mt-4 w-full" variant="primary" onClick={() => setDialog('pay')}>{v.starts_at ? 'Renew' : 'Subscribe and get the QR code'}</Button>}
              </Card>
              <Card><div className="mb-3 flex items-center justify-between"><h2 className="text-xl">QR code</h2><Status value={v.qr_status ?? 'none'}>{v.qr_id ? undefined : 'Not issued'}</Status></div>
                {v.qr_id ? <><p className="text-muted">Reference {v.qr_reference}. Scanned {v.scan_count} times.</p><Button className="mt-4 w-full" variant="outline" icon={QrCode} to={`/app/qr-codes?open=${v.qr_id}`}>View QR code</Button></>
                  : covered(v) ? <Button className="mt-2 w-full" variant="outline" busy={busy === 'qr'} onClick={async () => { await run('qr', () => api.post('/qr-codes', { vehicle_id: v.id }), 'QR code created'); done(); }}>Create QR code</Button> : <p className="text-muted">Issued as soon as your payment is confirmed.</p>}
              </Card>
              <Card><h2 className="mb-3 text-xl">Vehicle status</h2><p className="text-muted">{v.status === 'active' ? 'Turn the vehicle off to hide its QR page. Your subscription keeps running.' : 'This vehicle is off. Its QR page is hidden.'}</p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <Button variant="outline" icon={Power} busy={busy === 'status'} onClick={async () => { await run('status', () => api.post(`/vehicles/${v.id}/${v.status === 'active' ? 'deactivate' : 'activate'}`), v.status === 'active' ? 'Vehicle turned off' : 'Vehicle turned on'); done(); }}>{v.status === 'active' ? 'Turn off' : 'Turn on'}</Button>
                  <Button variant="ghost" className="!text-bad" icon={Trash2} onClick={() => setDialog({ title: 'Delete this vehicle?', body: v.subscription_id ? 'It will disappear from your account and its QR code will stop working for good. Payment records are kept. You must cancel an active subscription first.' : 'It has no payments, so it will be removed completely.', action: 'Delete vehicle', danger: true, onConfirm: async () => { await api.del(`/vehicles/${v.id}`); navigate('/app/vehicles', { replace: true }); } })}>Delete</Button>
                </div>
              </Card>
            </div>
          </div>
          {dialog === 'edit' && <VehicleForm vehicle={v} onClose={() => setDialog(null)} onSaved={saved('Changes saved')} />}
          {dialog === 'pay' && <SubscribeModal vehicle={v} onClose={() => setDialog(null)} onPaid={done} />}
          <Confirm request={typeof dialog === 'object' ? dialog : null} onClose={() => setDialog(null)} />
        </>
      )}
    </Loaded>
  );
}
