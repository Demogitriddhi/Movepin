// Runs the real app against a real, temporary database and a local stand-in for the Razorpay API.
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

const KEY_SECRET = crypto.randomBytes(12).toString('hex');
const WEBHOOK_SECRET = crypto.randomBytes(12).toString('hex');
const sign = (secret, value) => crypto.createHmac('sha256', secret).update(value).digest('hex');
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

function fakeRazorpay() {
  const state = { orders: new Map(), payments: new Map(), down: false, refundStatus: 'processed', n: 0 };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (state.down) return send(503, { error: { description: 'down' } });
    const [, kind, id, action] = req.url.split('/');
    if (req.method === 'POST' && kind === 'orders') {
      const order = { id: `order_T${(state.n += 1)}`, ...body };
      state.orders.set(order.id, order);
      return send(200, order);
    }
    if (kind === 'orders') return send(200, { items: [...state.payments.values()].filter((p) => p.order_id === id) });
    const payment = state.payments.get(id);
    if (!payment) return send(400, { error: { description: 'The id provided does not exist' } });
    if (action === 'capture') payment.status = 'captured';
    if (action === 'refund') {
      if (body.amount > payment.amount - payment.amount_refunded) return send(400, { error: { description: 'Refund exceeds payment' } });
      if (state.refundStatus === 'processed') payment.amount_refunded += body.amount;
      return send(200, { id: `rfnd_T${(state.n += 1)}`, status: state.refundStatus, amount: body.amount });
    }
    return send(200, payment);
  });
  return { state, server };
}

export async function boot(name) {
  const rzp = fakeRazorpay();
  const rzpPort = await listen(rzp.server);
  const storage = await fs.mkdtemp(path.join(os.tmpdir(), 'pn-test-'));
  Object.assign(process.env, {
    NODE_ENV: 'test',
    PUBLIC_APP_URL: 'http://localhost:5173',
    TRUST_PROXY: '1',
    DB_HOST: process.env.TEST_DB_HOST ?? '127.0.0.1',
    DB_PORT: process.env.TEST_DB_PORT ?? '3306',
    DB_USER: process.env.TEST_DB_USER ?? 'root',
    DB_PASSWORD: process.env.TEST_DB_PASSWORD ?? '',
    DB_NAME: `movepin_test_${name}_${process.pid}`,
    QR_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    HASH_SECRET: crypto.randomBytes(32).toString('hex'),
    RAZORPAY_KEY_ID: 'rzp_test_local',
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    RAZORPAY_API_BASE: `http://127.0.0.1:${rzpPort}`,
    STORAGE_DIR: storage,
  });
  const { migrate } = await import('../scripts/migrate.js');
  await migrate({ log: () => {} });
  const db = await import('../src/config/db.js');
  const { createApp } = await import('../src/app.js');
  const { hashPassword } = await import('../src/services/accountService.js');
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  let ip = 1;

  /** A browser: its own cookies and its own IP address, so rate limits do not leak between tests. */
  function client(address = `10.0.${ip >> 8}.${(ip += 1) & 255}`) {
    const jar = new Map();
    const cookies = () => [...jar].map((pair) => pair.join('=')).join('; ');
    const send = async (method, url, body, headers = {}) => {
      const form = body instanceof FormData;
      const res = await fetch(base + url, {
        method,
        headers: { 'X-Requested-With': 'Movepin', 'X-Forwarded-For': address, ...(jar.size && { Cookie: cookies() }), ...(body && !form && { 'Content-Type': 'application/json' }), ...headers },
        body: form || typeof body === 'string' ? body : body && JSON.stringify(body),
      });
      for (const c of res.headers.getSetCookie()) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(c);
        if (value) jar.set(name, value); else jar.delete(name);
      }
      const type = res.headers.get('content-type') ?? '';
      const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
      return { status: res.status, body: data, headers: res.headers };
    };
    return {
      ip: address,
      get: (u, h) => send('GET', u, undefined, h),
      post: (u, b, h) => send('POST', u, b, h),
      patch: (u, b) => send('PATCH', u, b),
      put: (u, b) => send('PUT', u, b),
      del: (u) => send('DELETE', u),
      cookie: cookies,
      useCookie: (c) => { jar.clear(); for (const pair of c.split('; ')) jar.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)); },
    };
  }

  const place = await db.one("SELECT s.id AS state_id, c.id AS city_id FROM cities c JOIN states s ON s.id = c.state_id WHERE s.name = 'Maharashtra' AND c.name = 'Pune'");
  let seq = 0;
  const person = (over = {}) => {
    seq += 1;
    return {
      full_name: `Asha Verma ${'ABCDEFGHIJ'[seq % 10]}`, email: `owner${seq}@example.com`, mobile: `98${String(70000000 + seq)}`, alt_mobile: '',
      address_line: `Flat ${seq}, Lotus Residency, MG Road`, city: 'Pune', state: 'Maharashtra', ...place, pincode: '411001', password: 'Correct-horse-9', confirm_password: over.password ?? 'Correct-horse-9', ...over,
    };
  };
  /** The newest OTP emailed to an address. */
  const otpFor = async (to) => {
    const dir = path.join(storage, 'outbox');
    for (const f of (await fs.readdir(dir)).sort().reverse()) {
      const mail = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
      const code = mail.to === to && /OTP: (\d{6})/.exec(mail.text)?.[1];
      if (code) return code;
    }
    throw new Error(`no OTP for ${to}`);
  };
  /** The whole registration: request an OTP, verify it, create the account. */
  const register = async (details, c = client()) => {
    const asked = await c.post('/auth/register/request-otp', details);
    if (asked.status !== 200) return asked;
    const email = details.email.trim().toLowerCase();
    const checked = await c.post('/auth/register/verify-otp', { email, otp: await otpFor(email) });
    if (checked.status !== 200) return checked;
    return c.post('/auth/register', { ...details, verification_token: checked.body.verification_token });
  };
  /** A whole owner login: the password, then the emailed OTP. Returns the first step that fails. */
  const login = async (c, details) => {
    const asked = await c.post('/auth/login', { identifier: details.email, ...details });
    if (asked.status !== 200) return asked;
    const { email } = details.email ? details : await db.one('SELECT email FROM users WHERE mobile = ?', [details.identifier.slice(-10)]);
    return c.post('/auth/login/verify-otp', { otp: await otpFor(email) });
  };
  const newUser = async (over) => {
    const c = client();
    const details = person(over);
    const res = await register(details, c);
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return { ...c, details, id: res.body.user.id };
  };
  const newVehicle = async (user, over = {}) => {
    seq += 1;
    const res = await user.post('/vehicles', { vehicle_type: 'car', registration_number: `MH 12 AB ${1000 + seq}`, brand: 'Tata', model: 'Nexon', colour: 'Blue', ...over });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.vehicle;
  };
  const newAdmin = async (role = 'super_admin') => {
    seq += 1;
    const email = `admin${seq}@example.com`;
    await db.query('INSERT INTO admin_users (full_name, email, password_hash, role) VALUES (?,?,?,?)', [`Admin ${role}`, email, await hashPassword('admin-pass-123'), role]);
    const c = client();
    const res = await c.post('/admin/auth/login', { email, password: 'admin-pass-123' });
    if (res.status !== 200) throw new Error(JSON.stringify(res.body));
    return { ...c, email };
  };
  const newPlan = async (over = {}) => {
    seq += 1;
    const { insertId } = await db.query('INSERT INTO subscription_plans (code, name, price_paise, gst_rate_bps, duration_days, is_active) VALUES (?,?,?,?,?,?)', [`plan-${seq}`, 'Annual', over.price ?? 49900, over.gst ?? 0, over.days ?? 365, over.active ?? 1]);
    return insertId;
  };
  /** What Razorpay does when the customer pays: records a payment and signs the result. */
  const customerPays = (order, over = {}) => {
    const payment = { id: `pay_T${(rzp.state.n += 1)}`, order_id: order.order_id, amount: order.amount, currency: 'INR', status: 'captured', method: 'upi', amount_refunded: 0, ...over };
    rzp.state.payments.set(payment.id, payment);
    return { payment, proof: { razorpay_order_id: order.order_id, razorpay_payment_id: payment.id, razorpay_signature: sign(KEY_SECRET, `${order.order_id}|${payment.id}`) } };
  };
  const webhook = (event, payment, { id = crypto.randomUUID(), secret = WEBHOOK_SECRET } = {}) => {
    const raw = JSON.stringify({ event, payload: { payment: { entity: payment } } });
    return client().post('/payments/webhook', raw, { 'x-razorpay-signature': sign(secret, raw), 'x-razorpay-event-id': id, 'Content-Type': 'application/json' });
  };
  const buy = async (user, vehicleId, planId) => {
    const order = await user.post('/payments/orders', { vehicle_id: vehicleId, plan_id: planId });
    if (order.status !== 201) throw new Error(JSON.stringify(order.body));
    const paid = customerPays(order.body);
    const res = await user.post('/payments/verify', paid.proof);
    if (res.body.payment?.status !== 'paid') throw new Error(JSON.stringify(res.body));
    const qr = (await user.get('/qr-codes')).body.items.find((q) => q.vehicle_id === vehicleId && q.status !== 'replaced');
    const detail = (await user.get(`/qr-codes/${qr.id}`)).body.qr;
    return { order: order.body, ...paid, qr: detail, token: detail.scan_url.split('/s/')[1] };
  };
  /** Opens the scan page and waits as long as a person would before submitting. */
  const scanAndWait = async (visitor, token) => {
    const page = await visitor.get(`/public/qr/${token}`);
    await new Promise((r) => setTimeout(r, 1550));
    return page.body.form_token;
  };

  const close = async () => {
    await new Promise((r) => setTimeout(r, 150));
    server.closeAllConnections();
    server.close();
    rzp.server.closeAllConnections();
    rzp.server.close();
    await db.query(`DROP DATABASE \`${process.env.DB_NAME}\``);
    await db.pool.end();
    await fs.rm(storage, { recursive: true, force: true });
  };
  return { base, db, rzp: rzp.state, storage, client, person, otpFor, register, login, newUser, newVehicle, newAdmin, newPlan, customerPays, webhook, buy, scanAndWait, close };
}
