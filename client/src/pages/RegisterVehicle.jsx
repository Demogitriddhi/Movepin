import { useState } from "react";
import { Link } from "react-router-dom";
import { VehicleForm } from "../components/dashboard/Vehicles.jsx";
import QrActivated from "../components/QrActivated.jsx";
import { registerVehiclePublic } from "../api/vehicleApi.js";
import { saveEditPass } from "../utils/editPass.js";

// Public page (no login): fill the vehicle form -> vehicle saved, QR created and active, edit PIN shown
const RegisterVehicle = () => {
  const [result, setResult] = useState(null);
  const [formKey, setFormKey] = useState(0);

  const submit = async (body) => {
    const data = await registerVehiclePublic(body);
    // Remember the edit pass so this device can edit later without the PIN
    saveEditPass(data.qr.token, data.edit_token);
    setResult(data);
    return data;
  };

  return (
    <div className="dash scan-page public-form-page">
      <header className="scan-header">
        <Link to="/" className="logo">
          <span className="logo-mark">M</span>
          Movepin<span className="logo-dot">.</span>
        </Link>
        <Link to="/" className="scan-back">← Back to website</Link>
      </header>

      <main className="scan-main">
        {result ? (
          <QrActivated
            qr={result.qr}
            vehicle={result.vehicle}
            pin={result.edit_pin}
            onAnother={() => { setResult(null); setFormKey((k) => k + 1); }}
          />
        ) : (
          <>
            <div className="scan-intro">
              <h1>Register your vehicle</h1>
              <p>Fill in your details and click Activate. You get your QR straight away. No account needed.</p>
            </div>
            <VehicleForm
              key={formKey}
              title="Vehicle registration form"
              submitLabel="Activate QR"
              submit={submit}
              onSaved={() => {}}
            />
          </>
        )}
      </main>
    </div>
  );
};

export default RegisterVehicle;
