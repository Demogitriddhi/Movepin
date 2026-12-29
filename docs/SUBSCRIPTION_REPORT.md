# Subscription, QR access and validation report

28 December 2026

## Summary

The annual subscription (₹365 + 18% GST = **₹430.70** for 365 days), automatic expiry, the locked scan page, validation, the first admin account and the extra admin figures are built. All 71 backend tests pass. They use a **simulated** Razorpay: no real Razorpay checkout has run yet, because that needs your test keys.

A subscription belongs to **one vehicle**, as before. An owner with two vehicles buys two.

## 1. Files created

- `backend/migrations/004_gst_and_365_day_terms.sql`
- `backend/src/utils/pricing.js`: the only place GST is calculated
- `backend/tests/subscription.test.js`
- `frontend/src/components/PriceBreakdown.jsx`
- `docs/SUBSCRIPTION_REPORT.md`

## 2. Files modified

**Backend**

- `package.json`, `scripts/create-admin.js`
- `src/config/constants.js`, `src/routes/index.js`, `src/jobs/index.js`, `src/utils/dates.js`
- `src/controllers/`: `adminController.js`, `authController.js`, `ownerController.js`, `publicController.js`
- `src/services/`: `contactService.js`, `paymentService.js`, `qrService.js`, `reportService.js`, `settingsService.js`, `subscriptionService.js`
- `src/validators/`: `common.js`, `schemas.js`
- `tests/`: `accounts.test.js`, `admin.test.js`, `helpers.js`, `payments.test.js`

**Frontend** (`src/`)

- `lib/`: `checkout.js`, `format.js`, `validate.js`; `hooks/useForm.js`
- `components/`: `AddressFields.jsx`, `SubscribeModal.jsx`, `brand.jsx`, `ui.jsx`
- `pages/public/`: `AuthPages.jsx`, `Pricing.jsx`, `ScanPage.jsx`
- `pages/app/`: `Account.jsx`, `Billing.jsx`, `Overview.jsx`, `QrCodes.jsx`, `Vehicles.jsx`
- `pages/admin/`: `Billing.jsx`, `Courier.jsx`, `Overview.jsx`, `People.jsx`, `Settings.jsx`

**Docs:** `README.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_REPORT.md`

## 3. Database migration

`004_gst_and_365_day_terms.sql` adds no tables:

- `subscription_plans`: GST rate, and term in days in place of months
- `payments`: base price and GST beside the total, term in days, and a `cancelled` status. The database checks that base + GST = total.
- Adds the Annual plan. Price, GST rate and term stay editable under Admin → Subscriptions → Plans.

It has been applied to `parknudge_dev`. The existing user and vehicle are still there. A backup from just before is in `C:\Users\fadad\parknudge-backups\parknudge_dev-before-004.sql`. It holds personal data, so keep it private.

## 4. APIs

All under `/api/v1`.

| API | Change |
|---|---|
| `POST /payments/:id/cancel` | **New.** Records a closed payment window, after checking with Razorpay that nothing was paid |
| `POST /payments/orders`, `/verify`, `/:id/refresh`, `/webhook`, `GET /payments` | Total includes GST; base and GST are stored and returned |
| `GET /public/plans` | Returns base, GST and total |
| `GET /public/qr/:token`, `POST …/requests`, `POST …/call`, `GET /public/requests/:token`, `POST …/cancel` | `403 SUBSCRIPTION_INACTIVE` without an active subscription |
| QR image, PDF, activate, regenerate, generate; courier order; owner reply | `409 SUBSCRIPTION_REQUIRED` without an active subscription |
| `GET /admin/overview` | Adds users without a subscription, successful payments, failed payments |
| `GET /admin/users`, `/admin/users/:id` | Adds the "never subscribed" filter, active subscription count, subscription history |
| `POST`, `PATCH /admin/plans`; extend subscription | GST rate, and days in place of months |
| Register, reset password, change password | New password rule, and `confirm_password` is required |

## 5. Razorpay

1. The server reads the price from the plan, adds GST, stores a pending payment and creates the order. The browser never sends an amount.
2. After checkout, the server verifies the signature, then fetches the payment from Razorpay and checks the order, amount, currency and captured status.
3. The webhook has its own signature check and ignores repeated events.
4. If both the browser and the webhook are missed, a scheduled job asks Razorpay about pending payments.

All of these use one database transaction with a row lock, so a payment activates once. Keys stay on the server; only the public key ID reaches the browser.

## 6. Activation and expiry

- A verified payment sets the start to now and the expiry to exactly 365 × 24 hours later.
- Renewing early adds 365 days to the current end. Renewing after expiry starts a new 365 days.
- A job runs every minute and marks lapsed subscriptions `expired`. Each scan also checks the date, so access stops on time even if the job is late.
- Payment and subscription history is never deleted.

## 7. QR access control

Without an active subscription (never paid, expired, cancelled or suspended), all five public routes return only this, with status 403:

> This vehicle owner's subscription is inactive or expired. Please ask the vehicle owner to activate their subscription to access contact details.

The reply holds no name, number, city or vehicle details. The QR itself does not change, so a printed card works again after renewal. A code the owner switched off, or one that was replaced, still shows "not available".

## 8. Validation

Checked in the browser and again on the server, with a message under each field and a red asterisk on required fields.

| Field | Rule |
|---|---|
| Mobile | Exactly 10 digits, starting 6 to 9; no letters, spaces, symbols or +91 |
| Email | Valid format, trimmed, lower-cased, no duplicates |
| New password | 8+ characters with upper case, lower case, number and special character; typed twice |
| Names, city, colour | Letters only, plus spaces and common punctuation |
| Pincode, number plate, vehicle, plan, courier, settings | Format and range checks |

The sign-in box still accepts a mobile number typed with +91 or spaces. Existing passwords keep working; the new rule applies when a password is set.

## 9. Admin account

`admin@gmail.com` exists in `parknudge_dev` as super admin. The password is stored only as a bcrypt hash. Signing in and opening the dashboard were tested against your running API.

On another server, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the terminal and run `npm run admin:init`. It does nothing if any admin exists.

## 10. Tests

**71 of 71 pass** on MariaDB 10.11.

| # | Scenario | Result |
|---|---|---|
| 1 | Valid registration | Pass, also in a browser |
| 2 | Invalid mobile | Pass, also in a browser |
| 3 | Invalid email | Pass, also in a browser |
| 4 | Weak password | Pass, also in a browser |
| 5 | Successful payment | Pass with simulated Razorpay, also in a browser |
| 6 | Failed payment | Pass with simulated Razorpay |
| 7 | Signature failure | Pass, also in a browser |
| 8 | Activation only after a verified payment | Pass |
| 9 | Active QR scan | Pass |
| 10 | Scan without a subscription | Pass |
| 11 | Scan after expiry | Pass, also in a browser |
| 12 | Direct API calls for personal data | Pass |
| 13 | Automatic expiry after 365 days | Pass. Dates were moved back 365 days, and the scheduled job then expired it by itself |
| 14 | Renewal after expiry | Pass |
| 15 | Admin login with the given credentials | Pass on your running API |
| 16 | Admin subscription management | Pass |
| 17 | Validation across forms | Pass on the server; the registration form was also checked in a browser |

**Not tested:** real Razorpay (test or live), real email, SMS, WhatsApp, calls or courier booking, and MySQL 8.

## 11. What you need to do

**To take a test payment**

1. Put `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (test mode) and `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`, then restart the API.
2. Razorpay cannot reach `localhost`, so webhooks need a public address or a tunnel. Checkout works without one.

**Before going live**

- Change the admin password. It was shared in a chat. If you do not own the `admin@gmail.com` mailbox, create an admin with your own address too: a password reset email would go to whoever does.
- Ask your accountant about GST. The app shows and stores the GST amount but does not produce tax invoices.
- Add privacy, terms and refund pages. Razorpay normally asks for them.
