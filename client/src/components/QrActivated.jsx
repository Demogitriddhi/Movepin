import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { qrImage, downloadSticker } from "../utils/qr.js";
import { formatRegNo } from "./dashboard/Vehicles.jsx";
import { DownloadIcon, LinkIcon } from "./dashboard/DashIcons.jsx";

// Shown right after a vehicle is saved: its active QR, and (without an account) the edit PIN
const QrActivated = ({ qr, vehicle, pin, onAnother }) => {
  const [src, setSrc] = useState("");
  useEffect(() => {
    qrImage(qr.token, 280).then(setSrc);
  }, [qr.token]);

  return (
    <div className="dash-card qr-activated">
      <div className="qr-activated-head">
        <span className="dash-status active">QR active</span>
        <h2>Your QR is ready!</h2>
        <p className="muted">
          <span className="vehicle-plate sm">{formatRegNo(vehicle.registration_no)}</span> is saved. Anyone who scans this QR
          will see your details.
        </p>
      </div>

      <div className="qr-activated-body">
        <div className="qr-picture qr-activated-picture">
          {src && <img src={src} alt={`QR code ${qr.label}`} />}
          <strong className="qr-label">{qr.label}</strong>
        </div>

        <div className="qr-activated-side">
          {pin && (
            <div className="pin-box">
              <span className="pin-box-label">Your edit PIN</span>
              <strong className="pin-box-value">{pin.replace(/(\d{3})(\d{3})/, "$1 $2")}</strong>
              <p>
                Write this down or take a screenshot. You need it to edit your details from another phone. On this
                device you won&apos;t be asked for it.
              </p>
            </div>
          )}
          <div className="qr-activated-actions">
            <button type="button" className="btn btn-primary" onClick={() => downloadSticker(qr.token, qr.label)}>
              <DownloadIcon /> Download QR sticker
            </button>
            <Link to={`/q/${qr.token}`} className="btn btn-outline">
              <LinkIcon /> View / edit my details
            </Link>
            {onAnother && (
              <button type="button" className="dash-link" onClick={onAnother}>Register another vehicle →</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default QrActivated;
