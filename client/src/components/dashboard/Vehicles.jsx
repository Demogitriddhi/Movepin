import { useCallback, useEffect, useState } from "react";
import FormInput from "../auth/FormInput.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { CarIcon, BikeIcon, TruckIcon, PlusIcon, EditIcon, PhoneIcon, TrashIcon, UserIcon, PinIcon, PowerIcon, BusIcon, RickshawIcon } from "./DashIcons.jsx";
import { getMyVehicles, addVehicle, updateVehicle, setVehicleStatus, deleteVehicle } from "../../api/vehicleApi.js";
import { VEHICLE_TYPES, RELATIONS, MAX_CONTACTS, labelOf } from "../../constants/vehicle.js";

export const typeIcon = (type) => {
  if (type === "bike") return <BikeIcon />;
  if (type === "car") return <CarIcon />;
  if (type === "bus") return <BusIcon />;
  if (type === "rickshaw") return <RickshawIcon />;
  return <TruckIcon />;
};

// "Other" vehicles show what the owner typed, e.g. "Tractor"
export const typeLabel = (vehicle) =>
  vehicle.type === "other" && vehicle.type_other ? vehicle.type_other : labelOf(VEHICLE_TYPES, vehicle.type);

// Same rules as the server, so most mistakes are caught before sending
const REGISTRATION_REGEX = /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/;
const NAME_REGEX = /^[\p{L} .'-]+$/u;
const normalizeRegNo = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
const cleanPhone = (value) => value.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");

// "GJ01AB1234" -> "GJ 01 AB 1234", "22BH1234AA" -> "22 BH 1234 AA"
export const formatRegNo = (value) => {
  const match =
    value.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/) || value.match(/^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/);
  return match ? match.slice(1).filter(Boolean).join(" ") : value;
};

// "9876543210" -> "98765 43210"
export const formatPhone = (phone) => phone.replace(/^(\d{5})(\d{5})$/, "$1 $2");

const checkName = (value, label, max) => {
  const name = value.trim();
  if (name.length < 2) return `Please enter the ${label}`;
  if (name.length > max) return `Cannot exceed ${max} characters`;
  if (!NAME_REGEX.test(name)) return "Only letters, spaces and . ' - are allowed";
  return null;
};

const validate = (form) => {
  const errors = {};
  if (!form.type) errors.type = "Please choose a vehicle type";
  else if (form.type === "other") {
    const typeOther = form.type_other.trim();
    if (typeOther.length < 2) errors.type_other = "Please enter the vehicle type";
    else if (typeOther.length > 50) errors.type_other = "Cannot exceed 50 characters";
  }

  const regNo = normalizeRegNo(form.registration_no);
  if (!regNo) errors.registration_no = "Please enter the registration number";
  else if (!REGISTRATION_REGEX.test(regNo)) errors.registration_no = "Enter a valid number, e.g. GJ 01 AB 1234";

  const checks = [
    ["registration_name", checkName(form.registration_name, "name on the registration (RC)", 100)],
    ["owner_name", checkName(form.owner_name, "full name", 100)],
    ["city", checkName(form.city, "city", 60)],
  ];
  checks.forEach(([field, error]) => error && (errors[field] = error));

  const seen = new Set();
  form.contacts.forEach((c, i) => {
    const phone = cleanPhone(c.phone);
    if (!/^[6-9]\d{9}$/.test(phone)) errors[`contacts.${i}.phone`] = "Enter a valid 10-digit mobile number";
    else if (seen.has(phone)) errors[`contacts.${i}.phone`] = "This number is already added";
    seen.add(phone);
    if (!c.relation) errors[`contacts.${i}.relation`] = "Choose a relation";
  });
  return errors;
};

// Loads the logged-in user's vehicles; shared by the Overview and My Vehicles tabs
export const useVehicles = (token) => {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getMyVehicles(token);
      setVehicles(data.vehicles);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { vehicles, loading, error, reload };
};

// Each repeater row needs a stable key so React keeps the right input focused when rows are removed
let rowKey = 0;
const newContact = (phone = "", relation = "") => ({ key: ++rowKey, phone, relation });

const initialForm = (vehicle, user) =>
  vehicle
    ? {
        type: vehicle.type,
        type_other: vehicle.type_other || "",
        registration_no: formatRegNo(vehicle.registration_no),
        registration_name: vehicle.registration_name,
        owner_name: vehicle.owner_name,
        city: vehicle.city,
        contacts: vehicle.contacts.length
          ? // A relation that was removed from the list (e.g. "self") must be chosen again
            vehicle.contacts.map((c) =>
              newContact(formatPhone(c.phone), RELATIONS.some((r) => r.id === c.relation) ? c.relation : "")
            )
          : [newContact()],
        direct_call_opt_in: Boolean(vehicle.direct_call_opt_in),
      }
    : {
        type: "",
        type_other: "",
        registration_no: "",
        registration_name: "",
        // Most people add their own vehicle, so start with their account details
        owner_name: user?.name || "",
        city: "",
        contacts: [newContact(user?.phone ? formatPhone(user.phone) : "")],
        direct_call_opt_in: false,
      };

// `submit(body)` replaces the normal add/update call (the QR scan page uses it to activate the QR)
export const VehicleForm = ({ token, vehicle, onSaved, onCancel, submit, title, submitLabel }) => {
  const { user } = useAuth();
  const editing = Boolean(vehicle);
  const [form, setForm] = useState(() => initialForm(vehicle, user));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };
  const handleChange = (e) => set(e.target.name, e.target.value);

  // ---- phone repeater ----
  const setContact = (index, field, value) => {
    setForm((f) => ({ ...f, contacts: f.contacts.map((c, i) => (i === index ? { ...c, [field]: value } : c)) }));
    setErrors((e) => ({ ...e, [`contacts.${index}.${field}`]: undefined, contacts: undefined }));
  };
  const addContact = () => setForm((f) => ({ ...f, contacts: [...f.contacts, newContact()] }));
  const removeContact = (index) => {
    setForm((f) => ({ ...f, contacts: f.contacts.filter((_, i) => i !== index) }));
    // Row errors are indexed, so they no longer line up after a removal
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith("contacts"))));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setServerError("Please fix the highlighted fields");
      return;
    }

    setSaving(true);
    setServerError("");
    try {
      const body = {
        ...form,
        registration_no: normalizeRegNo(form.registration_no),
        type_other: form.type === "other" ? form.type_other.trim() : "",
        contacts: form.contacts.map((c) => ({ phone: cleanPhone(c.phone), relation: c.relation })),
      };
      const data = submit
        ? await submit(body)
        : editing
          ? await updateVehicle(token, vehicle.id, body)
          : await addVehicle(token, body);
      onSaved(data.message);
    } catch (err) {
      setErrors(err.errors || {});
      setServerError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="dash-card vehicle-form" onSubmit={handleSubmit} noValidate>
      <div className="dash-card-head">
        <h3>{title || (editing ? "Edit vehicle" : "Add a vehicle")}</h3>
      </div>

      {serverError && <div className="auth-alert error" role="alert">{serverError}</div>}

      {/* ---------- Vehicle details ---------- */}
      <section className="form-section">
        <h4 className="form-section-title"><CarIcon /> Vehicle details</h4>

        <fieldset className={`vehicle-types ${errors.type ? "has-error" : ""}`}>
          <legend>Vehicle type</legend>
          <div className="vehicle-types-grid">
            {VEHICLE_TYPES.map((t) => (
              <label key={t.id} className={form.type === t.id ? "selected" : ""}>
                <input type="radio" name="type" value={t.id} checked={form.type === t.id} onChange={handleChange} />
                {typeIcon(t.id)}
                {t.label}
              </label>
            ))}
          </div>
          {errors.type && <span className="field-error">{errors.type}</span>}
        </fieldset>

        {form.type === "other" && (
          <FormInput
            label="Which vehicle?"
            name="type_other"
            value={form.type_other}
            onChange={handleChange}
            error={errors.type_other}
            placeholder="e.g. Tractor, Van, Tempo"
            autoComplete="off"
          />
        )}

        <div className="field-row">
          <FormInput
            label="Registration number"
            name="registration_no"
            value={form.registration_no}
            onChange={(e) => set("registration_no", e.target.value.toUpperCase())}
            error={errors.registration_no}
            placeholder="GJ 01 AB 1234"
            autoComplete="off"
          />
          <FormInput
            label="Vehicle registration name"
            name="registration_name"
            value={form.registration_name}
            onChange={handleChange}
            error={errors.registration_name}
            placeholder="Name as on the RC"
            autoComplete="off"
          />
        </div>
      </section>

      {/* ---------- Person details ---------- */}
      <section className="form-section">
        <h4 className="form-section-title"><UserIcon /> Person details</h4>

        <div className="field-row">
          <FormInput
            label="Full name"
            name="owner_name"
            value={form.owner_name}
            onChange={handleChange}
            error={errors.owner_name}
            placeholder="Your full name"
            icon={<UserIcon />}
            autoComplete="name"
          />
          <FormInput
            label="City"
            name="city"
            value={form.city}
            onChange={handleChange}
            error={errors.city}
            placeholder="e.g. Ahmedabad"
            icon={<PinIcon />}
            autoComplete="address-level2"
          />
        </div>

        <div className="contact-repeater">
          <span className="contact-repeater-label">Phone numbers</span>
          {form.contacts.map((c, i) => {
            const phoneError = errors[`contacts.${i}.phone`];
            const relationError = errors[`contacts.${i}.relation`];
            return (
              <div className="contact-row" key={c.key}>
                <div className={`field ${phoneError ? "has-error" : ""}`}>
                  <div className="field-control">
                    <span className="field-icon"><PhoneIcon /></span>
                    <span className="field-prefix">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={c.phone}
                      onChange={(e) => setContact(i, "phone", e.target.value)}
                      placeholder="98765 43210"
                      aria-label={`Phone number ${i + 1}`}
                      aria-invalid={Boolean(phoneError)}
                    />
                  </div>
                  {phoneError && <span className="field-error">{phoneError}</span>}
                </div>

                <div className={`field ${relationError ? "has-error" : ""}`}>
                  <div className="field-control">
                    <select
                      value={c.relation}
                      onChange={(e) => setContact(i, "relation", e.target.value)}
                      aria-label={`Relation for phone number ${i + 1}`}
                      aria-invalid={Boolean(relationError)}
                    >
                      <option value="">Relation</option>
                      {RELATIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                  </div>
                  {relationError && <span className="field-error">{relationError}</span>}
                </div>

                <button
                  type="button"
                  className="contact-remove"
                  onClick={() => removeContact(i)}
                  disabled={form.contacts.length === 1}
                  aria-label={`Remove phone number ${i + 1}`}
                  title={form.contacts.length === 1 ? "At least one number is required" : "Remove"}
                >
                  <TrashIcon />
                </button>
              </div>
            );
          })}
          {errors.contacts && <span className="field-error">{errors.contacts}</span>}

          {form.contacts.length < MAX_CONTACTS ? (
            <button type="button" className="contact-add" onClick={addContact}>
              <PlusIcon /> Add another number
            </button>
          ) : (
            <span className="contact-limit">You can add up to {MAX_CONTACTS} numbers</span>
          )}
        </div>

        <label className="checkbox vehicle-optin">
          <input
            type="checkbox"
            checked={form.direct_call_opt_in}
            onChange={(e) => set("direct_call_opt_in", e.target.checked)}
          />
          <span>
            Allow people who scan the QR to call these numbers directly
            <small>Off by default. When off, they can only send you an alert and your numbers stay private.</small>
          </span>
        </label>
      </section>

      <div className="vehicle-form-actions">
        {onCancel && (
          <button type="button" className="btn btn-outline" onClick={onCancel} disabled={saving}>Cancel</button>
        )}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : submitLabel || (editing ? "Save changes" : "Add vehicle")}
        </button>
      </div>
    </form>
  );
};

// "2026-11-28 22:39:26" -> "28 Nov 2026"
const formatDate = (value) => {
  const date = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

// Admins see every vehicle, so they also get an "Added by" column
const VehicleTable = ({ vehicles, busyId, onEdit, onToggleStatus, onDelete, isAdmin }) => (
  <div className="dash-card dash-table-card">
    <div className="dash-table-wrap">
      <table className="dash-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Registration no.</th>
            <th>Vehicle type</th>
            <th>Registration name</th>
            <th>Full name</th>
            <th>City</th>
            <th>Phone numbers</th>
            {isAdmin && <th>Added by</th>}
            <th>Status</th>
            <th className="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {vehicles.map((v, i) => {
            const active = v.status === "active";
            const busy = busyId === v.id;
            return (
              <tr key={v.id} className={active ? "" : "inactive"}>
                <td className="muted">{i + 1}</td>
                <td><span className="vehicle-plate sm">{formatRegNo(v.registration_no)}</span></td>
                <td>
                  <span className="table-type">{typeIcon(v.type)} {typeLabel(v)}</span>
                </td>
                <td className="wrap">{v.registration_name}</td>
                <td className="wrap">{v.owner_name}</td>
                <td>{v.city}</td>
                <td>
                  <ul className="table-phones">
                    {v.contacts.map((c) => (
                      <li key={c.phone}>
                        +91 {formatPhone(c.phone)}
                        <span className="table-relation">{labelOf(RELATIONS, c.relation)}</span>
                      </li>
                    ))}
                  </ul>
                  <span className="cell-sub">{v.direct_call_opt_in ? "Direct calls allowed" : "Numbers hidden from scanners"}</span>
                </td>
                {isAdmin && (
                  <td>
                    {v.account_name ? (
                      <>
                        {v.account_name}
                        <span className="cell-sub">{v.account_email}</span>
                      </>
                    ) : (
                      <span className="dash-status free">Public form</span>
                    )}
                  </td>
                )}
                <td>
                  <span className={`dash-status ${active ? "active" : ""}`}>{active ? "Active" : "Inactive"}</span>
                  <span className="cell-sub">Added {formatDate(v.created_at)}</span>
                </td>
                <td className="actions-col">
                  <div className="table-actions compact">
                    <button type="button" className="icon-btn edit" onClick={() => onEdit(v)} disabled={busy} title="Edit" aria-label="Edit">
                      <EditIcon /> <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      className={`icon-btn ${active ? "warn" : "ok"}`}
                      onClick={() => onToggleStatus(v)}
                      disabled={busy}
                      title={active ? "Deactivate" : "Activate"}
                      aria-label={active ? "Deactivate" : "Activate"}
                    >
                      <PowerIcon /> <span>{active ? "Deactivate" : "Activate"}</span>
                    </button>
                    <button type="button" className="icon-btn danger" onClick={() => onDelete(v)} disabled={busy} title="Delete" aria-label="Delete">
                      <TrashIcon /> <span>Delete</span>
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);

const Vehicles = ({ token, vehicles, loading, error, reload, onAdd, initialNotice = "" }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  // null = list, or the vehicle being edited
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(initialNotice);
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const openForm = (target) => {
    setNotice("");
    setActionError("");
    setEditing(target);
  };

  const handleSaved = async (message) => {
    setEditing(null);
    setNotice(message);
    await reload();
  };

  const toggleStatus = async (vehicle) => {
    const active = vehicle.status === "active";
    if (active && !window.confirm(`Deactivate ${formatRegNo(vehicle.registration_no)}? Its QR will stop working until you reactivate it.`)) return;

    setBusyId(vehicle.id);
    setNotice("");
    setActionError("");
    try {
      const data = await setVehicleStatus(token, vehicle.id, active ? "inactive" : "active");
      setNotice(data.message);
      await reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (vehicle) => {
    const regNo = formatRegNo(vehicle.registration_no);
    if (!window.confirm(`Delete ${regNo} permanently?\n\nThe vehicle and all its phone numbers will be removed. This cannot be undone.`)) return;

    setBusyId(vehicle.id);
    setNotice("");
    setActionError("");
    try {
      const data = await deleteVehicle(token, vehicle.id);
      setNotice(`${regNo}: ${data.message.toLowerCase()}`);
      await reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (editing) {
    return (
      <VehicleForm
        token={token}
        vehicle={editing}
        onSaved={handleSaved}
        onCancel={() => setEditing(null)}
      />
    );
  }

  if (loading && !vehicles.length) {
    return <div className="dash-card dash-loading">Loading your vehicles…</div>;
  }

  if (error) {
    return (
      <div className="dash-card">
        <div className="auth-alert error" role="alert">{error}</div>
        <button type="button" className="btn btn-primary btn-sm" onClick={reload}>Try again</button>
      </div>
    );
  }

  if (!vehicles.length) {
    return (
      <div className="dash-card dash-empty">
        <div className="dash-empty-icon"><CarIcon /></div>
        <h3>No vehicles yet</h3>
        <p>Add any vehicle you own. Each vehicle gets its own Movepin QR sticker.</p>
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          <PlusIcon /> Add Vehicle
        </button>
      </div>
    );
  }

  const activeCount = vehicles.filter((v) => v.status === "active").length;

  return (
    <>
      <div className="vehicles-head">
        <p>
          {vehicles.length} vehicle{vehicles.length === 1 ? "" : "s"} · {activeCount} active
          {isAdmin && <> · {vehicles.filter((v) => !v.user_id).length} from public form · showing all vehicles (admin)</>}
        </p>
        <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>
          <PlusIcon /> Add Vehicle
        </button>
      </div>

      {notice && <div className="auth-alert success" role="status">{notice}</div>}
      {actionError && <div className="auth-alert error" role="alert">{actionError}</div>}

      <VehicleTable
        vehicles={vehicles}
        busyId={busyId}
        onEdit={openForm}
        onToggleStatus={toggleStatus}
        onDelete={handleDelete}
        isAdmin={isAdmin}
      />
    </>
  );
};

export default Vehicles;
