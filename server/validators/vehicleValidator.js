import { normalizeRegistrationNo } from "../models/Vehicle.js";
import { VEHICLE_TYPES, RELATIONS, MAX_CONTACTS } from "../constants/vehicle.js";

// Shared by the vehicle routes and the QR activation route
export const VEHICLE_STATUSES = ["active", "inactive"];
// Indian plates, e.g. GJ01AB1234, DL3CAB1234, 22BH1234AA (checked after normalizing)
const REGISTRATION_REGEX = /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/;
const NAME_REGEX = /^[\p{L} .'-]+$/u;

const cleanPhone = (phone) => String(phone || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");

const checkName = (value, label, max) => {
  const name = String(value || "").trim();
  if (name.length < 2) return `Please enter the ${label}`;
  if (name.length > max) return `Cannot exceed ${max} characters`;
  if (!NAME_REGEX.test(name)) return "Only letters, spaces and . ' - are allowed";
  return null;
};

// Returns { errors, contacts } where contacts are cleaned [{ phone, relation }]
// Contact errors use keys like "contacts.0.phone" so the form can show them on the right row
export const validateVehicle = (data) => {
  const errors = {};

  if (!VEHICLE_TYPES.includes(data.type)) errors.type = "Please choose a vehicle type";
  else if (data.type === "other") {
    const typeOther = String(data.type_other || "").trim();
    if (typeOther.length < 2) errors.type_other = "Please enter the vehicle type";
    else if (typeOther.length > 50) errors.type_other = "Cannot exceed 50 characters";
  }

  const regNo = normalizeRegistrationNo(data.registration_no);
  if (!regNo) errors.registration_no = "Please enter the registration number";
  else if (!REGISTRATION_REGEX.test(regNo)) errors.registration_no = "Please enter a valid registration number, e.g. GJ01AB1234";

  const regNameError = checkName(data.registration_name, "name on the registration (RC)", 100);
  if (regNameError) errors.registration_name = regNameError;
  const ownerError = checkName(data.owner_name, "full name", 100);
  if (ownerError) errors.owner_name = ownerError;
  const cityError = checkName(data.city, "city", 60);
  if (cityError) errors.city = cityError;

  const list = Array.isArray(data.contacts) ? data.contacts : [];
  if (!list.length) errors.contacts = "Add at least one phone number";
  else if (list.length > MAX_CONTACTS) errors.contacts = `You can add up to ${MAX_CONTACTS} phone numbers`;

  const contacts = list.slice(0, MAX_CONTACTS).map((c) => ({ phone: cleanPhone(c?.phone), relation: c?.relation }));
  const seen = new Set();
  contacts.forEach((c, i) => {
    if (!/^[6-9]\d{9}$/.test(c.phone)) errors[`contacts.${i}.phone`] = "Enter a valid 10-digit mobile number";
    else if (seen.has(c.phone)) errors[`contacts.${i}.phone`] = "This number is already added";
    seen.add(c.phone);
    if (!RELATIONS.includes(c.relation)) errors[`contacts.${i}.relation`] = "Please choose a relation";
  });

  if (data.status !== undefined && !VEHICLE_STATUSES.includes(data.status)) errors.status = "Status must be active or inactive";
  return { errors, contacts };
};
