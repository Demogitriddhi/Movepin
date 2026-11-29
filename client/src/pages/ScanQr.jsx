import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { scanQrCode, activateQrPublic, verifyEditPin, getVehicleForEdit, updateVehicleWithPin } from "../api/qrApi.js";
import { getEditPass, saveEditPass, clearEditPass } from "../utils/editPass.js";
import QrActivated from "../components/QrActivated.jsx";
import { VehicleForm, typeIcon, typeLabel, formatPhone } from "../components/dashboard/Vehicles.jsx";
import { QrIcon, PhoneIcon, PinIcon, UserIcon, EditIcon } from "../components/dashboard/DashIcons.jsx";
import { formatRegNo } from "../components/dashboard/Vehicles.jsx";
import { RELATIONS, labelOf } from "../constants/vehicle.js";

const Shell = ({ label, children }) => (
  <div className="dash scan-page">
    <header className="scan-header">
      <Link to="/" className="logo">
        <span className="logo-mark">M</span>
        Movepin<span className="logo-dot">.</span>
      </Link>
      {label && <span className="scan-code"><QrIcon /> {label}</span>}
    </header>
    <main className="scan-main">{children}</main>
  </div>
);

const Message = ({ icon = <QrIcon />, title, text, children }) => (
  <div className="dash-card dash-empty">
    <div className="dash-empty-icon">{icon}</div>
    <h3>{title}</h3>
    {text && <p>{text}</p>}
    {children}
  </div>
);

// What a stranger sees after scanning a QR that is linked to a vehicle
const PublicVehicle = ({ vehicle }) => (
  <div className="dash-card scan-vehicle">
    <div className="scan-vehicle-top">
      <span className="dash-stat-icon">{typeIcon(vehicle.type)}</span>
      <div>
        <span className="vehicle-plate">{vehicle.registration_no}</span>
        <p className="muted">{typeLabel(vehicle)}</p>
      </div>
    </div>

    <dl className="dash-details cols">
      <div><dt><UserIcon /> Owner</dt><dd>{vehicle.owner_name}</dd></div>
      <div><dt><PinIcon /> City</dt><dd>{vehicle.city}</dd></div>
    </dl>

    {!vehicle.active ? (
      <div className="auth-alert warn">The owner has turned this QR off for now.</div>
    ) : vehicle.direct_call ? (
      <div className="scan-calls">
        <h4>Need this vehicle moved? Call the owner:</h4>
        {vehicle.contacts.map((c) => (
          <a key={c.phone} className="btn btn-primary scan-call" href={`tel:+91${c.phone}`}>
            <PhoneIcon /> +91 {formatPhone(c.phone)}
            <span className="scan-call-relation">{labelOf(RELATIONS, c.relation)}</span>
          </a>
        ))}
      </div>
    ) : (
      <div className="auth-alert success">
        The owner keeps their phone number private. Sending alerts to the owner is coming soon.
      </div>
    )}
  </div>
);

// The owner scanning their own QR: full details, and only they can edit them
// withAccount: the vehicle belongs to a Movepin account (show the dashboard link)
const OwnerVehicle = ({ vehicle, onEdit, withAccount = true }) => {
  const active = vehicle.status === "active";
  return (
    <div className="dash-card scan-vehicle">
      <div className="scan-owner-note">
        <strong>This is your QR.</strong> Only you can edit these details. Anyone else who scans it sees them read-only.
      </div>

      <div className="scan-vehicle-top">
        <span className="dash-stat-icon">{typeIcon(vehicle.type)}</span>
        <div>
          <span className="vehicle-plate">{formatRegNo(vehicle.registration_no)}</span>
          <p className="muted">{typeLabel(vehicle)}</p>
        </div>
        <span className={`dash-status scan-status ${active ? "active" : ""}`}>{active ? "QR active" : "QR turned off"}</span>
      </div>

      <dl className="dash-details cols">
        <div><dt>Vehicle registration name</dt><dd>{vehicle.registration_name}</dd></div>
        <div><dt>Full name</dt><dd>{vehicle.owner_name}</dd></div>
        <div><dt>City</dt><dd>{vehicle.city}</dd></div>
        <div><dt>Direct calls</dt><dd>{vehicle.direct_call_opt_in ? "Allowed" : "Off (numbers hidden)"}</dd></div>
        <div className="span-2">
          <dt>Phone numbers</dt>
          <dd>
            {vehicle.contacts.map((c) => (
              <span key={c.phone} className="scan-phone">+91 {formatPhone(c.phone)} · {labelOf(RELATIONS, c.relation)}</span>
            ))}
          </dd>
        </div>
      </dl>

      <div className="scan-owner-actions">
        {withAccount && <Link to="/dashboard" className="btn btn-outline">Go to dashboard</Link>}
        <button type="button" className="btn btn-primary" onClick={onEdit}><EditIcon /> Edit details</button>
      </div>
    </div>
  );
};

// "Is this your vehicle?" -> enter the edit PIN
const PinForm = ({ qrToken, onUnlocked, onCancel }) => {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) return setError("Enter the 6-digit PIN you got when you activated the QR");
    setChecking(true);
    setError("");
    try {
      const data = await verifyEditPin(qrToken, pin);
      saveEditPass(qrToken, data.edit_token);
      onUnlocked();
    } catch (err) {
      setError(err.errors?.pin || err.message);
    } finally {
      setChecking(false);
    }
  };

  return (
    <form className="dash-card pin-form" onSubmit={handleSubmit} noValidate>
      <h3>Edit your details</h3>
      <p className="muted">Enter the 6-digit edit PIN you got when this QR was activated.</p>
      <div className={`field ${error ? "has-error" : ""}`}>
        <div className="field-control">
          <input
            className="pin-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setError(""); }}
            placeholder="••••••"
            aria-label="Edit PIN"
            autoFocus
          />
        </div>
        {error && <span className="field-error">{error}</span>}
      </div>
      <div className="vehicle-form-actions">
        <button type="button" className="btn btn-outline" onClick={onCancel} disabled={checking}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={checking}>{checking ? "Checking…" : "Continue"}</button>
      </div>
    </form>
  );
};

const ScanQr = () => {
  const { qrToken } = useParams();
  const { token, user, isLoggedIn } = useAuth();
  const [scan, setScan] = useState(null);
  const [error, setError] = useState("");
  const [activated, setActivated] = useState(null); // response after filling a new QR
  const [pinVehicle, setPinVehicle] = useState(null); // owner without an account, unlocked by PIN
  const [askPin, setAskPin] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");

  // Re-checked after login/logout, because the owner sees more than a visitor.
  // If this browser holds an edit pass for the QR, load the full details for editing.
  const load = useCallback(async () => {
    try {
      const data = await scanQrCode(qrToken, token);
      setScan(data);
      const pass = getEditPass(qrToken);
      if (data.state === "assigned" && pass) {
        try {
          setPinVehicle((await getVehicleForEdit(qrToken, pass)).vehicle);
        } catch {
          clearEditPass(qrToken); // expired or for an old vehicle
          setPinVehicle(null);
        }
      } else {
        setPinVehicle(null);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [qrToken, token]);

  useEffect(() => {
    load();
  }, [load]);

  const afterSave = async (message) => {
    setEditing(false);
    setNotice(message);
    await load();
  };

  if (error) {
    return (
      <Shell>
        <Message title="QR code not found" text={error}>
          <Link to="/" className="btn btn-primary">Go to Movepin</Link>
        </Message>
      </Shell>
    );
  }

  if (!scan) {
    return <Shell><div className="dash-card dash-loading">Checking QR code…</div></Shell>;
  }

  // Just activated: show the QR (and the PIN if there is no account)
  if (activated) {
    return (
      <Shell label={scan.label}>
        <QrActivated qr={activated.qr} vehicle={activated.vehicle} pin={activated.edit_pin} />
      </Shell>
    );
  }

  // Owner: logged in to the account that owns it, or unlocked with the edit PIN
  const ownerVehicle = scan.state === "owner" ? scan.vehicle : pinVehicle;
  if (ownerVehicle) {
    const withAccount = scan.state === "owner";
    return (
      <Shell label={scan.label}>
        {notice && <div className="auth-alert success" role="status">{notice}</div>}
        {editing ? (
          <VehicleForm
            token={token}
            vehicle={ownerVehicle}
            title="Edit your QR details"
            submit={withAccount ? undefined : (body) => updateVehicleWithPin(qrToken, getEditPass(qrToken), body)}
            onSaved={afterSave}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <OwnerVehicle
            vehicle={ownerVehicle}
            withAccount={withAccount}
            onEdit={() => { setNotice(""); setEditing(true); }}
          />
        )}
      </Shell>
    );
  }

  // Someone else's active QR: read-only details
  if (scan.state === "assigned") {
    return (
      <Shell label={scan.label}>
        {askPin ? (
          <PinForm qrToken={qrToken} onUnlocked={() => { setAskPin(false); load(); }} onCancel={() => setAskPin(false)} />
        ) : (
          <>
            <PublicVehicle vehicle={scan.vehicle} />
            <p className="muted scan-owner-hint">
              Is this your vehicle?{" "}
              <button type="button" className="dash-link" onClick={() => setAskPin(true)}>Edit with your PIN</button>
            </p>
          </>
        )}
      </Shell>
    );
  }

  // New QR (inactive): anyone can fill the form to activate it, no login needed
  return (
    <Shell label={scan.label}>
      <div className="scan-intro">
        <h1>This QR is inactive</h1>
        <p>Fill in your vehicle and contact details, then click Activate. You can edit them any time later.</p>
      </div>
      {isLoggedIn && <p className="muted scan-as">Saving to your account: <strong>{user.name}</strong></p>}
      <VehicleForm
        token={token}
        title="Vehicle details for this QR"
        submitLabel="Activate QR"
        submit={async (body) => {
          const data = await activateQrPublic(qrToken, body, token);
          if (data.edit_token) saveEditPass(qrToken, data.edit_token);
          setActivated(data);
          return data;
        }}
        onSaved={() => {}}
      />
    </Shell>
  );
};

export default ScanQr;
