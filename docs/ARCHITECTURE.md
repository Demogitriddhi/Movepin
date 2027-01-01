# Movepin: architecture and design

Movepin is the product name. It is a setting (`website.brand_name`), so it can be changed from the admin panel.

## 1. Architecture overview

```
Browser (React SPA) ──/api/v1──▶ Express API ──▶ MySQL 8 / MariaDB 10.4+
   │                               │  ├─▶ Razorpay REST API   (orders, payments, refunds)
   └─ Razorpay Checkout.js         │  ├─▶ SMTP, SMS, WhatsApp (notification outbox)
                                   │  ├─▶ Exotel (masked calls), Shiprocket (courier), both optional
Razorpay webhooks ────────────────▶│  └─▶ storage/ (re-encoded vehicle images, private)
                                   └─ scheduled jobs (expiry, reminders, reconciliation, retry, retention)
```

- **One origin in production.** Express serves the built SPA, so cookies stay first-party. In development Vite proxies `/api`.
- **Layers.** Routes → validators → controllers → services (rules, transactions) → models (SQL).
- **External providers are adapters.** An unconfigured provider is reported as "not configured"; it is never faked.
- **Money** is integer paise. **Time** is stored in UTC and shown/reported in IST.

## 2. Database schema

| Table | Purpose | Key constraints |
|---|---|---|
| users | Owners, address, privacy and notification preferences | unique email, mobile |
| admin_users | Staff, separate from users | unique email; role |
| auth_sessions | Hashed login sessions for both kinds of account | unique token_hash |
| auth_tokens | Hashed single-use email confirmation tokens | unique token_hash; FK user |
| email_otps | Hashed OTPs for registration, password reset and login, with attempt and resend limits | unique (purpose, email), token_hash |
| vehicles | Many per user | FK user; unique live registration |
| subscription_plans | Admin-controlled base price, GST rate and term in days | unique code |
| subscriptions | One per vehicle, extended on renewal | unique vehicle; FK user, plan |
| payments | One per Razorpay order; base, GST, total and term snapshot | unique order id, payment id, receipt |
| webhook_events | Webhook idempotency | unique event id |
| qr_codes | Token hash + encrypted token | unique token_hash, reference, current vehicle |
| courier_orders | Address snapshot and delivery state | FK user, vehicle, QR |
| courier_events | Delivery timeline | FK courier order |
| scan_logs | Scans, with keyed IP hash (never the raw IP) | FK QR |
| contact_requests | Move / message / callback requests | unique status token hash |
| scan_blocks | Senders an owner has blocked | unique user + IP hash |
| notifications | In-app feed and delivery outbox | FK user; unique dedupe key |
| activity_logs | Append-only audit trail | indexed by entity, actor |
| system_settings | Typed key/value configuration | PK key |

**Retention.** Users, payments, subscriptions, QR codes and courier orders are never hard-deleted (`ON DELETE RESTRICT`).
A vehicle with no payment history is deleted outright; otherwise it is archived (`deleted_at`) and its registration number is freed.
Scanner names, phones, IP hashes and user agents are erased after `privacy.retention_days` (default 180).

"Only one live X" rules use a nullable unique column (`live_registration`, `current_vehicle_id`), which works the same on MySQL and MariaDB.

## 3. Frontend pages

- **Public:** `/`, `/pricing`, `/register`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/s/:token` (scan), `/r/:token` (request status)
- **Owner `/dashboard`** (old `/app` links redirect)**:** overview, profile, vehicles, vehicle detail, qr-codes, subscriptions, payments, deliveries, scans, requests, settings
- **Admin `/admin`:** login, forgot-password, overview, users, users/:id, vehicles, qr-codes, subscriptions, payments, courier, requests, reports, settings

## 4. API (`/api/v1`)

| Group | Endpoints |
|---|---|
| auth | register (request-otp, resend-otp, verify-otp, then register), login (then login/verify-otp, login/resend-otp), logout, logout-all, forgot-password (resend-otp, verify-otp), reset-password, verify-email, resend-verification, me (GET/PATCH), preferences, change-password |
| vehicles | CRUD, activate, deactivate, image (PUT/GET/DELETE) |
| subscriptions | list, cancel |
| payments | orders, verify, webhook, list, detail, refresh |
| qr-codes | list, generate, detail, image, card.pdf, activate, deactivate, regenerate |
| contact-requests | list, update status, block sender |
| notifications, scans, dashboard | feeds and overview |
| courier-orders | list, detail, create |
| public | config, plans, qr/:token, qr/:token/requests, qr/:token/call, requests/:token, cancel |
| admin | auth (login, logout, me, change-password, forgot-password (resend-otp, verify-otp), reset-password), overview, users, vehicles, qr-codes, plans, subscriptions, payments, courier-orders, contact-requests, scans, notifications, activity, reports, settings |

## 5. Authentication and authorization

1. Staff log in with email and password alone. An owner login has two steps: a correct password emails a 6-digit OTP and sets a short-lived `HttpOnly` cookie that ties the login to that account and browser; it opens no protected route. A session exists only after the OTP is verified. Registration verifies the email with an OTP too, so it signs the person in directly. An OTP lasts 5 minutes, works once and allows 5 wrong tries. Resending waits 60 seconds, and an address gets at most 5 codes an hour; completed logins do not count.
2. A completed login of either kind issues a random 256-bit session token in an `HttpOnly`, `SameSite=Lax`, `Secure` cookie. Only its SHA-256 hash is stored, so logout, suspension and password change revoke access immediately.
3. Owners and admins use different tables, cookies and middleware. An owner session is never accepted on `/admin`.
4. State-changing requests need an allowed `Origin` and a custom header (CSRF defence).
5. Every owner query is scoped by `user_id` in SQL. Someone else's record returns 404, not 403.
6. Admin roles map to permissions: `super_admin` (all), `operations`, `finance`, `support` (read-only).
7. Five failed logins lock an account for 15 minutes, on top of IP rate limits.

## 6. Payment flow

1. `POST /payments/orders`: the server reads the price from the plan, adds GST, stores a `pending` payment and creates the Razorpay order. An unpaid order from the last 30 minutes is reused.
2. The browser opens Checkout with the order id.
3. `POST /payments/verify`: HMAC signature check, **then** the payment is fetched from Razorpay and its order, amount, currency and status are compared.
4. The webhook independently does the same. A job reconciles anything left pending.
5. All three paths call one `settlePayment` transaction. It locks the payment row, so it runs once: payment paid → subscription extended → QR issued → courier order created → notifications queued.

## 7. QR lifecycle

`(paid) → active ⇄ inactive` · `active → expired → (renewal) active` · `any → suspended (admin only)` · `any → replaced (final)`

- Token: 24 random bytes, base64url. Stored as a SHA-256 hash (lookup) and AES-256-GCM ciphertext (so the QR can be drawn again).
- The scan page needs all of: active QR, active vehicle, active owner and an unexpired subscription, checked live on each scan. If only the subscription is missing, public routes answer `403 SUBSCRIPTION_INACTIVE` with no owner or vehicle details.
- Any other state returns a generic "unavailable" with no vehicle or owner data.
- Regeneration invalidates the old token in the same transaction and starts a replacement card.

## 8. Courier workflow

`pending → processing → printed → dispatched → in_transit → delivered`, with `failed` and `returned`, both of which can go back to `processing`.
Created on first activation (renewals keep the card). The address is copied at creation. Admins print cards in batches, then enter tracking details or book through Shiprocket when configured.

## 9. Milestones

1. Schema and backend core · 2. Accounts and vehicles · 3. Payments, subscriptions, QR · 4. Scan, requests, notifications · 5. Courier and admin · 6. Automated tests · 7. Frontend · 8. Browser verification and report
