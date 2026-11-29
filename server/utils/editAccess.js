import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// Owners without an account edit their vehicle with a 6-digit PIN.
// The PIN is shown once and stored only as a bcrypt hash.
export const newEditPin = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
export const hashEditPin = (pin) => bcrypt.hash(pin, 10);
export const checkEditPin = (pin, hash) => (hash ? bcrypt.compare(String(pin || ""), hash) : false);

// After the PIN is checked once, the browser keeps this signed edit pass so it is not asked again.
// It only works for this one QR + vehicle.
const PURPOSE = "vehicle-edit";
export const createEditToken = (qrId, vehicleId) =>
  jwt.sign({ purpose: PURPOSE, qr: qrId, vehicle: vehicleId }, process.env.JWT_SECRET, { expiresIn: "365d" });

export const verifyEditToken = (token, qrId, vehicleId) => {
  try {
    const data = jwt.verify(String(token || ""), process.env.JWT_SECRET);
    return data.purpose === PURPOSE && data.qr === qrId && data.vehicle === vehicleId;
  } catch {
    return false;
  }
};
