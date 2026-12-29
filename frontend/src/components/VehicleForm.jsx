import { ImagePlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from '../hooks/useForm.js';
import { api, http } from '../lib/api.js';
import { label, plate, VEHICLE_TYPES } from '../lib/format.js';
import { vehicleRules } from '../lib/validate.js';
import { FormMessage } from './feedback.jsx';
import { Button, Field, Input, Modal, Select } from './ui.jsx';

/** Add or edit a vehicle. `admin` edits any vehicle, including its registration number. */
export function VehicleForm({ vehicle, admin, onClose, onSaved }) {
  const [file, setFile] = useState(null);
  const locked = !admin && Boolean(vehicle?.qr_id);
  const form = useForm(
    { vehicle_type: vehicle?.vehicle_type ?? '', registration_number: plate(vehicle?.registration_number), brand: vehicle?.brand ?? '', model: vehicle?.model ?? '', colour: vehicle?.colour ?? '' },
    { rules: vehicleRules, submit: async (v) => {
      const base = admin ? '/admin/vehicles' : '/vehicles';
      let { vehicle: saved } = vehicle ? await api.patch(`${base}/${vehicle.id}`, v) : await api.post(base, v);
      let imageError = null;
      if (file) {
        const data = new FormData();
        data.set('image', file);
        // The vehicle is already saved, so a rejected photo must not look like a failed save.
        try { saved = (await http.put(`/vehicles/${saved.id}/image`, data)).data.vehicle; } catch (e) { imageError = e.message; }
      }
      onSaved(saved, imageError);
    } },
  );
  return (
    <Modal open onClose={onClose} title={vehicle ? 'Edit vehicle' : 'Add a vehicle'}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <FormMessage>{form.message}</FormMessage>
        <Input label="Registration number" placeholder="MH 12 AB 1234" autoCapitalize="characters" autoComplete="off" maxLength={18} disabled={locked} hint={locked ? 'Locked because a QR code has been issued. Contact support to correct it.' : undefined} className="uppercase" {...form.field('registration_number')} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Vehicle type" placeholder="Select a type" options={VEHICLE_TYPES.map((t) => ({ value: t, label: label(t) }))} {...form.field('vehicle_type')} />
          <Input label="Colour" maxLength={40} {...form.field('colour')} />
          <Input label="Brand" maxLength={60} placeholder="Tata" {...form.field('brand')} />
          <Input label="Model" maxLength={60} placeholder="Nexon" {...form.field('model')} />
        </div>
        {!admin && (
          <Field label="Vehicle image" optional id="f-image" hint="JPG, PNG or WebP, up to 5 MB. Only you can see it.">
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-mist px-4 py-2.5 hover:border-navy focus-within:outline-3 focus-within:outline-navy">
              <ImagePlus className="size-5 text-muted" /><span className="truncate">{file?.name ?? (vehicle?.has_image ? 'Replace the image' : 'Choose an image')}</span>
              <input id="f-image" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files[0] ?? null)} />
            </label>
          </Field>
        )}
        <div className="flex justify-end gap-2.5"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={form.busy}>{vehicle ? 'Save changes' : 'Add vehicle'}</Button></div>
      </form>
    </Modal>
  );
}
