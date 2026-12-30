import { z } from 'zod';
import { STATES, VEHICLE_TYPES } from '../config/constants.js';

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
export const str = (label, min, max) =>
  z.string({ error: `${label} is required` }).trim()
    .min(min, min <= 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`)
    .refine((v) => !CONTROL.test(v), `${label} contains invalid characters`);

export const emptyToNull = (schema) => z.preprocess((v) => (v === '' || v === undefined ? null : v), schema.nullable());

export const email = z.string({ error: 'Email is required' }).trim().toLowerCase().min(1, 'Email is required').max(190, 'Email is too long').pipe(z.email('Enter a valid email address'));

/** Exactly ten digits. Letters, spaces, +91 and other symbols are refused, not cleaned up. */
export const mobile = z.string({ error: 'Mobile number is required' }).trim()
  .min(1, 'Mobile number is required')
  .regex(/^\d+$/, 'Use digits only, without +91, spaces or symbols')
  .length(10, 'Mobile number must be exactly 10 digits')
  .regex(/^[6-9]/, 'Indian mobile numbers start with 6, 7, 8 or 9');

/** Signing in stays forgiving: people may type their own number as +91 98765 43210. */
export const signInMobile = z.string()
  .transform((v) => v.replace(/[\s()-]/g, '').replace(/^(?:\+91|0091|91(?=\d{10}$)|0(?=\d{10}$))/, ''))
  .pipe(mobile);

export const personName = (label, max) => str(label, 2, max)
  .refine((v) => /^\p{L}[\p{L}\p{M}\s.'’-]*$/u.test(v), `${label} can contain only letters, spaces, dots, hyphens and apostrophes`);
const words = (label, min, max) => str(label, min, max).refine((v) => /^\p{L}[\p{L}\p{M}\s.,&/()'-]*$/u.test(v), `${label} can contain only letters`);
const withText = (label, min, max) => str(label, min, max).refine((v) => /[\p{L}\d]/u.test(v), `Enter a valid ${label.toLowerCase()}`);

// bcrypt only reads the first 72 bytes, so longer passwords are refused rather than silently cut.
export const newPassword = z.string({ error: 'Password is required' })
  .min(1, 'Password is required')
  .min(8, 'Password must be at least 8 characters')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Password is too long')
  .refine((v) => /[A-Z]/.test(v), 'Password must include an uppercase letter')
  .refine((v) => /[a-z]/.test(v), 'Password must include a lowercase letter')
  .refine((v) => /\d/.test(v), 'Password must include a number')
  .refine((v) => /[^A-Za-z0-9\s]/.test(v), 'Password must include a special character, such as @ or #');
export const confirmation = z.string({ error: 'Confirm the password' }).min(1, 'Confirm the password');
export const passwordsMatch = (field, message = 'The passwords do not match') => [(v) => v[field] === v.confirm_password, { path: ['confirm_password'], message, when: ({ value }) => Boolean(value?.[field] && value?.confirm_password) }];

/** Standard plates (MH12AB1234, DL1CAB1234) and Bharat series (22BH1234AA). */
export const registration = z.string({ error: 'Registration number is required' })
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  .pipe(z.string().regex(/^(?:[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}|\d{2}BH\d{4}[A-Z]{1,2})$/, 'Enter a valid registration number, e.g. MH12AB1234'));

export const address = {
  address_line: str('Residential address', 10, 400).refine((v) => /\p{L}/u.test(v), 'Enter a complete address'),
  city: words('City', 2, 80),
  state: z.enum(STATES, { error: 'Select a state' }),
  pincode: z.string({ error: 'Pincode is required' }).trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit pincode'),
};

/** Ids from the state and city lists. The controller checks that they belong together. */
const listId = (label) => z.coerce.number({ error: `Select a ${label}` }).int(`Select a ${label}`).positive(`Select a ${label}`);
export const location = { state_id: listId('state'), city_id: listId('city') };

export const vehicleFields = {
  vehicle_type: z.enum(VEHICLE_TYPES, { error: 'Select a vehicle type' }),
  brand: withText('Brand', 1, 60),
  model: withText('Model', 1, 60),
  colour: words('Colour', 2, 40),
};

export const idParam = z.object({ id: z.coerce.number().int().positive() });
export const tokenParam = z.object({ token: z.string().regex(/^[\w-]{20,64}$/) });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(v)));
export const paging = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const blank = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());
export const listQuery = (statuses) => z.object({
  ...paging,
  q: blank(z.string().trim().max(100)),
  status: blank(z.enum(statuses)),
  from: blank(day),
  to: blank(day),
  user_id: blank(z.coerce.number().int().positive()),
  vehicle_id: blank(z.coerce.number().int().positive()),
});
export const dateRange = z.object({ from: blank(day), to: blank(day) });
