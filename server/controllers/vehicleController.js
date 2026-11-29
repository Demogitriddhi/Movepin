import Vehicle, { normalizeRegistrationNo } from "../models/Vehicle.js";
import { validateVehicle, VEHICLE_STATUSES } from "../validators/vehicleValidator.js";
import QrCode from "../models/QrCode.js";
import { newEditPin, hashEditPin, createEditToken } from "../utils/editAccess.js";

// Admins manage every vehicle (null = no owner filter); everyone else only their own
const scope = (req) => (req.user.role === "admin" ? null : req.user.id);

const badRequest = (res, errors) =>
  res.status(400).json({ success: false, message: "Please fix the errors below", errors });

const registrationTaken = (res) =>
  res.status(409).json({
    success: false,
    message: "This vehicle is already registered",
    errors: { registration_no: "This registration number is already registered" },
  });

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// GET /api/vehicles  - the logged-in user's vehicles
export const getMyVehicles = async (req, res) => {
  const vehicles = req.user.role === "admin" ? await Vehicle.findAllWithAccount() : await Vehicle.findAllByUser(req.user.id);
  res.json({ success: true, count: vehicles.length, vehicles });
};

// GET /api/vehicles/:id
export const getVehicle = async (req, res) => {
  const id = parseId(req.params.id);
  const vehicle = id && (await Vehicle.findByIdForUser(id, scope(req)));
  if (!vehicle) return res.status(404).json({ success: false, message: "Vehicle not found" });
  res.json({ success: true, vehicle });
};

// POST /api/vehicles
export const createVehicle = async (req, res) => {
  const data = { ...req.body };
  delete data.status; // new vehicles always start active

  const { errors, contacts } = validateVehicle(data);
  if (Object.keys(errors).length) return badRequest(res, errors);
  data.contacts = contacts;

  const existing = await Vehicle.findByRegistrationNo(data.registration_no);
  if (existing) {
    // The owner deactivated it earlier and is adding it again: bring it back with the new details
    if (existing.user_id === req.user.id && existing.status === "inactive") {
      const vehicle = await Vehicle.updateForUser(existing.id, req.user.id, { ...data, status: "active" });
      return res.status(200).json({ success: true, message: "Vehicle re-activated", vehicle });
    }
    return registrationTaken(res);
  }

  const vehicle = await Vehicle.create(req.user.id, data);
  res.status(201).json({ success: true, message: "Vehicle added successfully", vehicle });
};

// PATCH /api/vehicles/:id  - send only the fields you want to change
// (`contacts`, when sent, replaces the whole list)
export const updateVehicle = async (req, res) => {
  const id = parseId(req.params.id);
  const current = id && (await Vehicle.findByIdForUser(id, scope(req)));
  if (!current) return res.status(404).json({ success: false, message: "Vehicle not found" });

  const allowed = ["type", "type_other", "registration_no", "registration_name", "owner_name", "city", "contacts", "direct_call_opt_in", "status"];
  const changes = Object.fromEntries(Object.entries(req.body || {}).filter(([key]) => allowed.includes(key)));
  const data = { ...current, ...changes };

  const { errors, contacts } = validateVehicle(data);
  if (Object.keys(errors).length) return badRequest(res, errors);
  data.contacts = contacts;

  if (normalizeRegistrationNo(data.registration_no) !== current.registration_no) {
    const existing = await Vehicle.findByRegistrationNo(data.registration_no);
    if (existing && existing.id !== id) return registrationTaken(res);
  }

  const vehicle = await Vehicle.updateForUser(id, scope(req), data);
  res.json({ success: true, message: "Vehicle updated", vehicle });
};

// PATCH /api/vehicles/:id/status  - body: { status: "active" | "inactive" }
export const setVehicleStatus = async (req, res) => {
  const id = parseId(req.params.id);
  const { status } = req.body || {};
  if (!VEHICLE_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, message: "Status must be active or inactive" });
  }
  const vehicle = id && (await Vehicle.setStatusForUser(id, scope(req), status));
  if (!vehicle) return res.status(404).json({ success: false, message: "Vehicle not found" });
  res.json({ success: true, message: status === "active" ? "Vehicle activated" : "Vehicle deactivated", vehicle });
};

// POST /api/public/vehicles  - no login: the website's "Register Vehicle" form
// The vehicle is saved without an account, so nobody can edit it afterwards
export const createPublicVehicle = async (req, res) => {
  const data = { ...req.body };
  delete data.status;

  const { errors, contacts } = validateVehicle(data);
  if (Object.keys(errors).length) return badRequest(res, errors);
  data.contacts = contacts;

  if (await Vehicle.findByRegistrationNo(data.registration_no)) return registrationTaken(res);

  // Saved without an account; a new QR is created already active, and the owner gets an edit PIN
  const pin = newEditPin();
  const pinHash = await hashEditPin(pin);
  let qr;
  const vehicle = await Vehicle.create(null, data, async (connection, vehicleId) => {
    qr = await QrCode.createForVehicle(connection, vehicleId);
    await QrCode.setEditPin(connection, vehicleId, pinHash);
  });
  const { id: qrId } = await QrCode.findByToken(qr.token);

  res.status(201).json({
    success: true,
    message: "Vehicle registered and QR activated",
    vehicle,
    qr,
    edit_pin: pin,
    edit_token: createEditToken(qrId, vehicle.id),
  });
};

// DELETE /api/vehicles/:id  - removes the vehicle and its phone numbers permanently
export const deleteVehicle = async (req, res) => {
  const id = parseId(req.params.id);
  const done = id && (await Vehicle.deleteForUser(id, scope(req)));
  if (!done) return res.status(404).json({ success: false, message: "Vehicle not found" });
  res.json({ success: true, message: "Vehicle deleted" });
};
