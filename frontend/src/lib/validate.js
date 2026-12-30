/** Quick checks while the person types. The server repeats every one of them. */
const required = (what) => (v) => (String(v ?? '').trim() ? null : `${what} is required`);
const mobile = (v) => {
  const text = String(v ?? '').trim();
  if (!text) return 'Mobile number is required';
  if (!/^\d+$/.test(text)) return 'Use digits only, without +91, spaces or symbols';
  if (text.length !== 10) return 'Mobile number must be exactly 10 digits';
  return /^[6-9]/.test(text) ? null : 'Indian mobile numbers start with 6, 7, 8 or 9';
};
const email = (v) => (!String(v ?? '').trim() ? 'Email is required' : /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(String(v).trim()) ? null : 'Enter a valid email address');
const PASSWORD_CHECKS = [
  [(v) => v.length >= 8, 'Password must be at least 8 characters'],
  [(v) => /[A-Z]/.test(v), 'Password must include an uppercase letter'],
  [(v) => /[a-z]/.test(v), 'Password must include a lowercase letter'],
  [(v) => /\d/.test(v), 'Password must include a number'],
  [(v) => /[^A-Za-z0-9\s]/.test(v), 'Password must include a special character, such as @ or #'],
];
export const PASSWORD_HINT = 'At least 8 characters, with an uppercase letter, a lowercase letter, a number and a special character.';
const letters = (what, n, pattern, message) => (v) => { const text = String(v ?? '').trim(); return !text ? `${what} is required` : text.length < n ? `${what} must be at least ${n} characters` : pattern.test(text) ? null : `${what} ${message}`; };
const name = (what) => letters(what, 2, /^\p{L}[\p{L}\p{M}\s.'’-]*$/u, 'can contain only letters, spaces, dots, hyphens and apostrophes');
const words = (what) => letters(what, 2, /^\p{L}[\p{L}\p{M}\s.,&/()'-]*$/u, 'can contain only letters');
const withText = (what) => letters(what, 1, /[\p{L}\d]/u, 'is not valid');
/** The field may be left empty. The form uses this mark to decide which labels get an asterisk. */
const optional = (rule) => Object.assign((v, all) => (String(v ?? '').trim() ? rule(v, all) : null), { optional: true });
const whole = (what, min, max) => (v) => (String(v ?? '').trim() && Number.isInteger(Number(v)) && v >= min && v <= max ? null : `${what} must be a whole number from ${min} to ${max}`);
const plate = (v) => (!String(v ?? '').trim() ? 'Registration number is required' : /^(?:[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(String(v).toUpperCase().replace(/[^A-Z0-9]/g, '')) ? null : 'Enter a valid registration number, e.g. MH 12 AB 1234');

export const rules = {
  required,
  mobile,
  optionalMobile: optional(mobile),
  otherMobile: optional((v, all) => mobile(v) ?? (v.trim() === String(all.mobile).trim() ? 'Use a different alternate number' : null)),
  email,
  identifier: (v) => { const text = String(v ?? '').trim(); return !text ? 'Email or mobile number is required' : text.includes('@') ? email(text) : /^\+?[\d\s()-]{10,}$/.test(text) ? null : 'Enter your email or 10-digit mobile number'; },
  name,
  words,
  withText,
  optional,
  whole,
  pincode: (v) => (!String(v ?? '').trim() ? 'Pincode is required' : /^[1-9]\d{5}$/.test(String(v).trim()) ? null : 'Enter a valid 6-digit pincode'),
  password: (v) => (!v ? 'Password is required' : PASSWORD_CHECKS.find(([ok]) => !ok(v))?.[1] ?? null),
  confirm: (field, message = 'The passwords do not match') => (v, all) => (!v ? 'Confirm the password' : v === all[field] ? null : message),
  otp: (v) => (!v ? 'Enter the OTP' : /^\d{6}$/.test(v) ? null : 'Enter the 6-digit OTP'),
  plate,
  min: (what, n) => (v) => (!String(v ?? '').trim() ? `${what} is required` : String(v).trim().length >= n ? null : `${what} must be at least ${n} characters`),
};
export const addressRules = { address_line: rules.min('Residential address', 10), city: rules.words('City'), state: rules.required('State'), pincode: rules.pincode };
/** Registration picks the place from lists, so it checks ids instead of typed names. */
export const locationRules = { address_line: addressRules.address_line, state_id: rules.required('State'), city_id: rules.required('City'), pincode: rules.pincode };
export const vehicleRules = { vehicle_type: rules.required('Vehicle type'), registration_number: rules.plate, brand: rules.withText('Brand'), model: rules.withText('Model'), colour: rules.words('Colour') };
