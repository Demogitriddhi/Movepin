import { z } from 'zod';
import { COURIER_STATUSES, ROLE_PERMISSIONS } from '../config/constants.js';
import { address, confirmation, email, emptyToNull, location, mobile, newPassword, passwordsMatch, personName, registration, str, vehicleFields } from './common.js';

const profile = { full_name: personName('Full name', 120), mobile, alt_mobile: emptyToNull(mobile), ...address };
const differentMobiles = [(v) => !v.alt_mobile || v.alt_mobile !== v.mobile, { path: ['alt_mobile'], message: 'Use a different alternate number' }];
const secret = z.string().regex(/^[\w-]{20,100}$/, 'This link is not valid');

const newAccount = z.object({ ...profile, ...location, email, password: newPassword, confirm_password: confirmation }).omit({ state: true, city: true });
const accountRules = (schema) => schema.refine(...differentMobiles).refine(...passwordsMatch('password', 'Password and Confirm Password do not match.'));
const otpToken = z.string({ error: 'Verify your email address first' }).regex(/^[\w-]{20,100}$/, 'Verify your email address first');
export const registerOtp = accountRules(newAccount);
export const register = accountRules(newAccount.extend({ verification_token: otpToken }));
export const otpEmail = z.object({ email });
const otp = z.string({ error: 'Enter the OTP' }).trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP');
export const otpCheck = z.object({ email, otp });
export const loginOtp = z.object({ otp });
export const updateProfile = z.object(profile).refine(...differentMobiles);
export const login = z.object({ identifier: str('Email or mobile number', 3, 190), password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200) });
export const adminLogin = z.object({ email, password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200) });
export const reset = z.object({ token: otpToken, password: newPassword, confirm_password: confirmation }).refine(...passwordsMatch('password', 'New Password and Confirm Password do not match.'));
export const verifyEmail = z.object({ token: secret });
export const changePassword = z.object({ current_password: z.string({ error: 'Enter your current password' }).min(1, 'Enter your current password').max(200), new_password: newPassword, confirm_password: confirmation }).refine(...passwordsMatch('new_password'));
export const preferences = z.object({
  display_name: emptyToNull(str('Display name', 2, 60)),
  name_visibility: z.enum(['full', 'first', 'hidden']),
  call_mode: z.enum(['callback', 'direct', 'off']),
  notify_email: z.boolean(),
  notify_sms: z.boolean(),
  notify_whatsapp: z.boolean(),
});

export const vehicleCreate = z.object({ ...vehicleFields, registration_number: registration });
export const vehicleUpdate = vehicleCreate.partial().refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export const vehicleRef = z.object({ vehicle_id: z.coerce.number().int().positive() });

export const startPayment = z.object({ vehicle_id: z.coerce.number().int().positive(), plan_id: z.coerce.number().int().positive() });
const rzpId = z.string().regex(/^\w{5,40}$/);
export const verifyPayment = z.object({ razorpay_order_id: rzpId, razorpay_payment_id: rzpId, razorpay_signature: z.string().regex(/^[0-9a-f]{64}$/i) });

const sender = { name: emptyToNull(personName('Name', 60)), phone: emptyToNull(mobile), form_token: z.string().max(200).default(''), website: z.string().max(200).default('') };
export const contactRequest = z.object({ request_type: z.enum(['move_vehicle', 'message']), message: str('Message', 5, 500), ...sender });
export const callRequest = z.object({ message: z.string().trim().max(300).default(''), ...sender });
export const requestUpdate = z.object({ status: z.enum(['acknowledged', 'resolved']), owner_reply: emptyToNull(str('Reply', 2, 200)) });

const reason = str('Reason', 3, 300);
export const admin = {
  userUpdate: z.object({ ...profile, email }).refine(...differentMobiles),
  userStatus: z.object({ status: z.enum(['active', 'inactive', 'suspended']), reason: emptyToNull(reason) }),
  vehicleStatus: z.object({ status: z.enum(['active', 'inactive']) }),
  qrStatus: z.object({ status: z.enum(['active', 'inactive', 'suspended']), reason: emptyToNull(reason) }),
  reason: z.object({ reason }),
  plan: z.object({
    code: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,40}$/, 'Use lower-case letters, numbers and hyphens'),
    name: str('Plan name', 2, 80),
    description: emptyToNull(str('Description', 2, 300)),
    price_paise: z.number({ error: 'Enter a price' }).int().min(100, 'The minimum price is ₹1').max(100_000_00, 'The price is too high'),
    gst_rate_bps: z.number({ error: 'Enter a GST rate' }).int().min(0, 'GST cannot be negative').max(4000, 'GST can be at most 40%'),
    duration_days: z.number({ error: 'Enter a duration' }).int().min(1, 'Enter at least 1 day').max(1825, 'Enter at most 1825 days'),
    is_active: z.boolean(),
    sort_order: z.number().int().min(-1000).max(1000).default(0),
  }),
  extend: z.object({ days: z.number({ error: 'Enter the days' }).int().min(1, 'Enter at least 1 day').max(1095, 'Enter at most 1095 days'), reason }),
  suspend: z.object({ suspended: z.boolean(), reason }),
  refund: z.object({ amount_paise: z.number().int().min(100).optional(), reason, cancel_subscription: z.boolean().default(false) }),
  courier: z.object({
    status: z.enum(COURIER_STATUSES).optional(),
    courier_partner: emptyToNull(str('Courier partner', 2, 80)).optional(),
    tracking_number: emptyToNull(str('Tracking number', 3, 80)).optional(),
    tracking_url: emptyToNull(z.url({ protocol: /^https?$/, error: 'Enter a full web address' }).max(300)).optional(),
    note: emptyToNull(str('Note', 2, 300)).optional(),
  }),
  printCards: z.object({ ids: z.string().regex(/^\d+(,\d+){0,99}$/).transform((v) => v.split(',').map(Number)) }),
  profile: z.object({ full_name: personName('Full name', 120) }),
  role: z.enum(Object.keys(ROLE_PERMISSIONS)),
};
