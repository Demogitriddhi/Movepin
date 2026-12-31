# Movepin

A QR card for vehicles. Someone who is blocked in scans the card and messages or calls the owner without seeing private details. Owners pay a yearly subscription per vehicle, and the QR code is created only after the payment is confirmed.

- [Architecture and design](docs/ARCHITECTURE.md)
- [Implementation report](docs/IMPLEMENTATION_REPORT.md): what is built, test results, known issues
- [Subscription, QR access and validation report](docs/SUBSCRIPTION_REPORT.md)

`backend/` is the Express API, `frontend/` is the React site (public pages, owner dashboard, admin panel).

## Run it on your computer

You need a current Node.js LTS or newer, and MySQL 8+ or MariaDB 10.4+ (start MySQL in XAMPP).

**1. API** (from the project folder)

```powershell
cd backend
npm install
npm run setup
```

`npm run setup` creates `backend/.env` with random secrets. XAMPP's default database login (root, no password, port 3306) already matches it. Otherwise edit the `DB_*` lines.

```powershell
npm run migrate
$env:ADMIN_EMAIL = "you@yourdomain.com"
npm run admin:init
npm run dev
```

`migrate` creates the database, the tables and the Annual plan. `admin:init` asks for a password and creates the first admin; it changes nothing if an admin already exists. Add more admins with `npm run admin:create -- --email … --name "…"`.

**2. Site** (in a second terminal, from the project folder)

```powershell
cd frontend
npm install
npm run dev
```

- Site: http://localhost:5173
- Admin: http://localhost:5173/admin/login

**3. First steps**

1. In the admin panel, open Subscriptions, then Plans, and check the Annual plan (₹365 + 18% GST for 365 days).
2. Put your Razorpay **test** keys in `backend/.env` and restart the API.
3. Register an owner, add a vehicle and pay. Every owner login needs an OTP sent by email; staff log in with their password alone. Without SMTP settings, emails are written to `backend/storage/outbox`.

To scan a code with a real phone, `PUBLIC_APP_URL` must be an address the phone can open; `localhost` is not.

## Tests

The tests create and drop their own `movepin_test_*` database.

```powershell
cd backend
npm test
```

Set `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER` and `TEST_DB_PASSWORD` if your database is not at the XAMPP defaults.

## Go live

1. Set the API address in `frontend/.env.production` (`VITE_API_URL`), then build the site: `npm run build` in `frontend`. Upload everything in `frontend/dist`, including the hidden `.htaccess`. To let the API serve `frontend/dist` from one process instead, leave `VITE_API_URL` empty.
2. In `backend/.env` set `NODE_ENV=production`, an https `PUBLIC_APP_URL`, `TRUST_PROXY` (usually `1` behind nginx or a load balancer), a dedicated database user, live Razorpay keys and SMTP.
3. Back up the database, run `npm run migrate`, then `npm start` under a process manager. Owners cannot log in without working SMTP.
4. In Razorpay, add the webhook `https://<your-domain>/api/v1/payments/webhook` with the secret from `RAZORPAY_WEBHOOK_SECRET` and these events: `payment.captured`, `payment.authorized`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`.
5. Back up the database, `backend/storage` and `QR_ENCRYPTION_KEY`. Without that key, existing QR codes cannot be drawn again.

**Set the final domain before printing cards.** The address is inside every printed code.

Every setting is explained in [backend/.env.example](backend/.env.example).
