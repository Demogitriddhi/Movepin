import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { boot } from './helpers.js';

let t; let plan;
before(async () => { t = await boot('scan'); plan = await t.newPlan(); });
after(() => t.close());

const owned = async () => { const u = await t.newUser(); const v = await t.newVehicle(u); return { u, v, ...(await t.buy(u, v.id, plan)) }; };
const ask = (form_token, over = {}) => ({ request_type: 'move_vehicle', message: 'Your vehicle is blocking my parking space. Please move it.', name: 'Ravi', phone: '9812345678', form_token, ...over });

describe('scan', { concurrency: 6 }, () => {
  test('the page shows the vehicle and no private details', async () => {
    const { u, v, token } = await owned();
    const res = await t.client().get(`/public/qr/${token}`);
    assert.equal(res.body.vehicle.registration_number, v.registration_number);
    assert.equal(res.body.owner_name, 'Asha');
    const text = JSON.stringify(res.body);
    for (const secret of [u.details.email, u.details.mobile, u.details.address_line, u.details.pincode, u.details.full_name, 'Lotus']) assert.ok(!text.includes(secret), `leaked ${secret}`);
    assert.ok(!/"(user_|vehicle_)?id"/.test(text));
  });

  test('tokens are long, random and never stored in clear', async () => {
    const { token, qr } = await owned();
    assert.equal(token.length, 32);
    const row = await t.db.one('SELECT * FROM qr_codes WHERE id = ?', [qr.id]);
    assert.ok(!JSON.stringify(row).includes(token));
    for (const guess of ['1', String(qr.id), 'x'.repeat(32)]) assert.equal((await t.client().get(`/public/qr/${guess}`)).status, 404);
  });

  test('deactivating hides everything; reactivating restores it', async () => {
    const { v, u, token, qr } = await owned();
    assert.equal((await u.post(`/qr-codes/${qr.id}/deactivate`)).body.qr.status, 'inactive');
    const res = await t.client().get(`/public/qr/${token}`);
    assert.equal(res.status, 410);
    assert.ok(!JSON.stringify(res.body).includes(v.registration_number));
    assert.equal((await t.client().post(`/public/qr/${token}/requests`, ask('x'))).status, 410);
    await u.post(`/qr-codes/${qr.id}/activate`);
    assert.equal((await t.client().get(`/public/qr/${token}`)).status, 200);
    await u.post(`/vehicles/${v.id}/deactivate`);
    assert.equal((await t.client().get(`/public/qr/${token}`)).status, 410);
  });

  test('regeneration kills the old code, keeps one live code and limits owners', async () => {
    const { u, v, token, qr } = await owned();
    const fresh = (await u.post(`/qr-codes/${qr.id}/regenerate`)).body.qr;
    const next = fresh.scan_url.split('/s/')[1];
    assert.notEqual(next, token);
    assert.equal((await t.client().get(`/public/qr/${token}`)).status, 410);
    assert.equal((await t.client().get(`/public/qr/${next}`)).status, 200);
    assert.equal((await u.post(`/qr-codes/${qr.id}/activate`)).body.error.code, 'QR_REPLACED');
    assert.equal((await u.get(`/qr-codes/${qr.id}/image`)).status, 409);
    const second = (await u.post(`/qr-codes/${fresh.id}/regenerate`)).body.qr;
    assert.equal((await u.post(`/qr-codes/${second.id}/regenerate`)).body.error.code, 'REGENERATION_LIMIT');
    const orders = await t.db.query('SELECT qr_code_id FROM courier_orders WHERE vehicle_id = ?', [v.id]);
    assert.deepEqual(orders.map((o) => o.qr_code_id), [second.id], 'the unprinted card follows the new code');
  });

  test('PNG and PDF downloads', async () => {
    const { u, qr } = await owned();
    const png = await u.get(`/qr-codes/${qr.id}/image?download=1`);
    assert.equal(png.body.subarray(1, 4).toString(), 'PNG');
    assert.match(png.headers.get('content-disposition'), /attachment/);
    // The site is on another origin and sends the session cookie, so a wildcard would be refused.
    const shown = await u.get(`/qr-codes/${qr.id}/image`, { Origin: 'http://localhost:5173' });
    assert.equal(shown.headers.get('content-type'), 'image/png');
    assert.equal(shown.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(shown.headers.get('access-control-allow-credentials'), 'true');
    const pdf = await u.get(`/qr-codes/${qr.id}/card.pdf`);
    assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF');
  });

  test('a request is saved, notified, acknowledged and resolved, and the sender can follow it', async () => {
    const { u, token } = await owned();
    const visitor = t.client();
    const form = await t.scanAndWait(visitor, token);
    const sent = await visitor.post(`/public/qr/${token}/requests`, ask(form));
    assert.equal(sent.status, 201);
    await new Promise((r) => setTimeout(r, 400));
    const status = async () => (await visitor.get(`/public/requests/${sent.body.status_token}`)).body.request;
    assert.equal((await status()).status, 'notified');
    const item = (await u.get('/contact-requests')).body.items[0];
    assert.equal(item.scanner_phone, '9812345678');
    await u.patch(`/contact-requests/${item.id}`, { status: 'acknowledged', owner_reply: 'Coming in 5 minutes' });
    assert.deepEqual([(await status()).status, (await status()).owner_reply], ['acknowledged', 'Coming in 5 minutes']);
    await u.patch(`/contact-requests/${item.id}`, { status: 'resolved' });
    assert.equal((await visitor.post(`/public/requests/${sent.body.status_token}/cancel`)).status, 409);
    const feed = (await u.get('/notifications')).body;
    assert.ok(feed.items.some((n) => n.type === 'contact_request') && feed.items.some((n) => n.type === 'scan'));
  });

  test('the sender can cancel', async () => {
    const { token } = await owned();
    const visitor = t.client();
    const sent = await visitor.post(`/public/qr/${token}/requests`, ask(await t.scanAndWait(visitor, token)));
    assert.equal((await visitor.post(`/public/requests/${sent.body.status_token}/cancel`)).body.request.status, 'cancelled');
  });

  test('spam controls: missing form token, instant posts, links, honeypot and per-sender limits', async () => {
    const { u, token } = await owned();
    const visitor = t.client();
    const send = (b) => visitor.post(`/public/qr/${token}/requests`, b);
    assert.equal((await send(ask(''))).body.error.code, 'FORM_EXPIRED');
    const instant = (await visitor.get(`/public/qr/${token}`)).body.form_token;
    assert.equal((await send(ask(instant))).status, 429);
    const form = await t.scanAndWait(visitor, token);
    assert.equal((await send(ask(form, { message: 'Click https://bad.example now' }))).body.error.code, 'LINKS_NOT_ALLOWED');
    assert.equal((await send(ask(form, { website: 'spam' }))).status, 201);
    assert.equal((await u.get('/contact-requests')).body.total, 0, 'honeypot submissions are dropped');
    const codes = [];
    for (let i = 0; i < 4; i += 1) codes.push((await send(ask(form))).status);
    assert.deepEqual(codes, [201, 201, 201, 429]);
  });

  test('a blocked sender cannot write again', async () => {
    const { u, token } = await owned();
    const visitor = t.client();
    const form = await t.scanAndWait(visitor, token);
    await visitor.post(`/public/qr/${token}/requests`, ask(form));
    const { id } = (await u.get('/contact-requests')).body.items[0];
    assert.equal((await u.post(`/contact-requests/${id}/block`)).status, 200);
    assert.equal((await visitor.post(`/public/qr/${token}/requests`, ask(form))).status, 429);
  });

  test('call modes: callback hides the number, direct reveals it only on request, off refuses', async () => {
    const { u, token } = await owned();
    const prefs = (call_mode) => u.patch('/auth/preferences', { display_name: '', name_visibility: 'hidden', call_mode, notify_email: true, notify_sms: true, notify_whatsapp: true });
    const visitor = t.client();
    const form = await t.scanAndWait(visitor, token);
    assert.equal((await visitor.post(`/public/qr/${token}/call`, { form_token: form })).status, 422);
    const callback = await visitor.post(`/public/qr/${token}/call`, { form_token: form, phone: '9812345678' });
    assert.equal(callback.body.mode, 'callback');
    assert.ok(!JSON.stringify(callback.body).includes(u.details.mobile));
    await prefs('direct');
    const page = await visitor.get(`/public/qr/${token}`);
    assert.equal(page.body.owner_name, null);
    assert.ok(!JSON.stringify(page.body).includes(u.details.mobile));
    assert.equal((await visitor.post(`/public/qr/${token}/call`, { form_token: form })).body.tel, `+91${u.details.mobile}`);
    await prefs('off');
    assert.equal((await visitor.post(`/public/qr/${token}/call`, { form_token: form })).body.error.code, 'CALLS_OFF');
  });

  test('repeat views count once and store no raw IP', async () => {
    const { u, qr, token } = await owned();
    const visitor = t.client();
    for (let i = 0; i < 3; i += 1) await visitor.get(`/public/qr/${token}`);
    assert.equal((await u.get(`/qr-codes/${qr.id}`)).body.qr.scan_count, 1);
    assert.ok(!JSON.stringify(await t.db.query('SELECT * FROM scan_logs WHERE qr_code_id = ?', [qr.id])).includes(visitor.ip));
  });
});
