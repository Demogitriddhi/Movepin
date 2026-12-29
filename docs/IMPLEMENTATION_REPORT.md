# Implementation report

28 December 2026

This covers the first build. Pricing with GST, 365-day terms, the locked scan page and stricter validation came later: see the [subscription report](SUBSCRIPTION_REPORT.md).

## Summary

All requested modules are built. The backend tests pass (58 at the time, 71 now), and the main journeys work in a browser. Real providers (Razorpay, email, SMS, WhatsApp, calls, Shiprocket) have **not** been exercised, because they need your accounts. Do that in their test modes before launch.

## Completed modules

| Module | What works |
|---|---|
| Accounts | Register, sign in by email or mobile, email verification, password reset, sign out everywhere |
| Vehicles | Several per owner, photo, edit, activate, deactivate, remove |
| Subscriptions | Admin-priced plans, one yearly subscription per vehicle, renewal, expiry, reminders |
| Payments | Razorpay order, signature check, webhook, reconciliation, duplicate protection, refunds |
| QR codes | Created after confirmed payment; PNG and PDF; activate, deactivate, regenerate |
| Public scan page | Ask to move, notify, call; status page for the sender; spam limits and blocking |
| Notifications | Dashboard, email, SMS and WhatsApp with retries |
| Printed card and courier | Print-ready PDF with bleed, status history, tracking, optional Shiprocket booking |
| Owner dashboard | Overview, profile, vehicles, QR codes, subscriptions, payments, deliveries, scans, requests, settings |
| Admin panel | Overview, users, vehicles, QR codes, subscriptions and plans, payments, courier, requests and scans, reports (CSV and Excel), settings |

Admin roles are super admin, operations, finance and support.

## Database tables

18 tables, plus `schema_migrations`:

- **Accounts:** `users`, `admin_users`, `auth_sessions`, `auth_tokens`, `system_settings`, `activity_logs`
- **Vehicles and billing:** `vehicles`, `subscription_plans`, `subscriptions`, `payments`, `webhook_events`
- **QR and contact:** `qr_codes`, `scan_logs`, `contact_requests`, `scan_blocks`, `notifications`
- **Courier:** `courier_orders`, `courier_events`

## APIs

All under `/api/v1`, except `GET /api/health`. The full list is in `backend/src/routes/index.js`.

| Group | Endpoints |
|---|---|
| `public` | config, plans, QR lookup, send request, call, request status, cancel |
| `auth` | register, login, logout, logout-all, forgot and reset password, verify and resend email, me, preferences, change password |
| `dashboard`, `scans`, `notifications` | owner summary, scan history, notifications, mark all read |
| `vehicles` | list, create, read, update, remove, activate, deactivate, image |
| `subscriptions` | list, cancel |
| `payments` | create order, verify, webhook, list, read, refresh |
| `qr-codes` | list, generate, read, PNG, PDF card, activate, deactivate, regenerate |
| `contact-requests` | list, reply or update, block sender |
| `courier-orders` | list, create, read |
| `admin` | sign-in, overview, activity, users, vehicles, QR codes, plans, subscriptions, payments and refunds, courier and card printing, requests, scans, notifications, reports, settings |

## Environment variables

`npm run setup` creates `backend/.env`. Descriptions are in `backend/.env.example`.

| Purpose | Variables |
|---|---|
| Required | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PUBLIC_APP_URL`, `QR_ENCRYPTION_KEY`, `HASH_SECRET` |
| Required for sales | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Required for live email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` |
| Server | `NODE_ENV`, `PORT`, `CORS_ORIGINS`, `TRUST_PROXY`, `DB_POOL_SIZE`, `SESSION_DAYS`, `ADMIN_SESSION_HOURS` |
| Optional SMS | `SMS_PROVIDER` with `MSG91_*` or `TWILIO_*` |
| Optional WhatsApp | `WHATSAPP_PROVIDER` with `META_WHATSAPP_*` or `TWILIO_*` |
| Optional private calls | `CALL_PROVIDER` with `EXOTEL_*` |
| Optional courier booking | `COURIER_PROVIDER` with `SHIPROCKET_*` |

## Setup

See the [README](../README.md).

## Testing results

**Automated: 58 of 58 passed at this stage**, against a separate MariaDB 10.11 with a simulated Razorpay API. They cover registration and login, several vehicles, payment verification, webhooks and duplicates, 16 purchases at once, QR creation and activation, scanning, contact requests, spam limits, courier steps, refunds, admin roles, subscription expiry, and access to other people's data.

**In a browser, with simulated payment:**

| Check | Result |
|---|---|
| Register, add vehicle, pay, receive QR | Pass |
| QR on the PDF card and the print sheet decodes to the right scan page | Pass |
| Scan, ask to move, owner replies | Pass |
| Courier order from pending to dispatched; owner sees tracking | Pass |
| All five reports download as CSV and Excel | Pass |
| Owner sign-in refused by admin API, and the reverse | Pass |
| 28 owner, admin and public views at phone width without sideways scrolling | Pass |

**Not tested**

- Real Razorpay checkout, email, SMS, WhatsApp, Exotel or Shiprocket
- MySQL 8 itself (only MariaDB)
- Refund buttons, password reset and email verification pages in a browser (their APIs are tested)
- A printed card scanned with a phone
- Load testing or an outside security review

## Known issues

**Before launch**

- There are no privacy policy, terms or refund pages. You need to supply the text; Razorpay normally asks for them before activating live payments.
- SMS in India needs a DLT-approved template, and WhatsApp needs an approved template.
- Set the final `PUBLIC_APP_URL` before printing any card.

**Limits of this version**

- Without Exotel, "Call owner" sends the owner a callback request. If an owner chooses to allow direct calls, the person scanning sees their number.
- Mobile numbers are not checked with a one-time code, and email verification is offered but not enforced.
- Nobody checks that a person owns the number plate they register.
- Owners cannot close their own account, and there are no GST invoices.
- Extra admins are created with `npm run admin:create`, not in the panel.
- General rate limits are kept in memory per server. Use a shared store such as Redis before running several servers. Contact-request limits already use the database.
- The `&` in the project folder name breaks npm's command shortcuts on Windows. The included scripts avoid this; tools you add later may not.
