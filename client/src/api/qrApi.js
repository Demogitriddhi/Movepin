import { request } from "./authApi.js";

export const getMyQrCodes = (token) => request("/qr", { token });

export const generateQrCodes = (token, quantity) => request("/qr", { method: "POST", body: { quantity }, token });

// Only works for QR codes not linked to a vehicle
export const deleteQrCode = (token, id) => request(`/qr/${id}`, { method: "DELETE", token });

// Login optional: what scanning the QR should show ({ state: "free" | "owner" | "assigned", ... })
// Sending the token lets the server recognise the vehicle's owner
export const scanQrCode = (qrToken, token) => request(`/public/qr/${encodeURIComponent(qrToken)}`, { token });

// Saves the vehicle form and links it to the QR
export const activateQrCode = (token, qrToken, vehicle) =>
  request(`/qr/${encodeURIComponent(qrToken)}/activate`, { method: "POST", body: vehicle, token });

// ---------- No login ----------

// Fill the form on a new QR to activate it. With a login token the vehicle goes into that account;
// without one the response includes { edit_pin, edit_token } for editing later
export const activateQrPublic = (qrToken, vehicle, token) =>
  request(`/public/qr/${encodeURIComponent(qrToken)}/activate`, { method: "POST", body: vehicle, token });

// Owner without an account: PIN -> { edit_token }
export const verifyEditPin = (qrToken, pin) =>
  request(`/public/qr/${encodeURIComponent(qrToken)}/verify-pin`, { method: "POST", body: { pin } });

export const getVehicleForEdit = (qrToken, editToken) =>
  request(`/public/qr/${encodeURIComponent(qrToken)}/edit`, { headers: { "X-Edit-Token": editToken } });

export const updateVehicleWithPin = (qrToken, editToken, vehicle) =>
  request(`/public/qr/${encodeURIComponent(qrToken)}/edit`, { method: "PUT", body: vehicle, headers: { "X-Edit-Token": editToken } });
