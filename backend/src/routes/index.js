import { Router } from 'express';
import { z } from 'zod';
import { COURIER_STATUSES, PAYMENT_STATUSES, QR_STATUSES, REQUEST_STATUSES, SUBSCRIPTION_STATUSES } from '../config/constants.js';
import * as admin from '../controllers/adminController.js';
import * as adminPassword from '../controllers/adminPasswordController.js';
import * as auth from '../controllers/authController.js';
import * as owner from '../controllers/ownerController.js';
import * as pub from '../controllers/publicController.js';
import * as vehicle from '../controllers/vehicleController.js';
import { permit, requireAdmin, requireUser } from '../middleware/auth.js';
import * as limit from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { uploadImage } from '../services/imageService.js';
import { dateRange, idParam, listQuery, tokenParam } from '../validators/common.js';
import * as s from '../validators/schemas.js';

const id = validate({ params: idParam });
const token = validate({ params: tokenParam });
const body = (schema) => validate({ body: schema });
const list = (statuses = ['-']) => validate({ query: listQuery(statuses) });

export const api = Router();

// ── Public ──
api.get('/public/config', pub.config);
api.get('/public/plans', pub.plans);
api.get('/public/states', pub.states);
api.get('/public/states/:id/cities', id, pub.cities);
api.get('/public/qr/:token', limit.scanLimit, token, pub.scan);
api.post('/public/qr/:token/requests', limit.contactLimit, token, body(s.contactRequest), pub.createRequest);
api.post('/public/qr/:token/call', limit.contactLimit, token, body(s.callRequest), pub.call);
api.get('/public/requests/:token', limit.statusLimit, token, pub.requestStatus);
api.post('/public/requests/:token/cancel', limit.statusLimit, token, pub.cancelRequest);

// ── Authentication ──
api.post('/auth/register/request-otp', limit.otpSendLimit, body(s.registerOtp), auth.requestRegistrationOtp);
api.post('/auth/register/resend-otp', limit.otpSendLimit, body(s.otpEmail), auth.resendRegistrationOtp);
api.post('/auth/register/verify-otp', limit.otpVerifyLimit, body(s.otpCheck), auth.verifyRegistrationOtp);
api.post('/auth/register', limit.registerLimit, body(s.register), auth.register);
api.post('/auth/login', ...limit.loginLimit, body(s.login), auth.login);
api.post('/auth/login/resend-otp', limit.otpSendLimit, auth.resendLoginOtp);
api.post('/auth/login/verify-otp', limit.otpVerifyLimit, body(s.loginOtp), auth.verifyLoginOtp);
api.post('/auth/forgot-password', limit.otpSendLimit, body(s.otpEmail), auth.forgotPassword);
api.post('/auth/forgot-password/resend-otp', limit.otpSendLimit, body(s.otpEmail), auth.forgotPassword);
api.post('/auth/forgot-password/verify-otp', limit.otpVerifyLimit, body(s.otpCheck), auth.verifyResetOtp);
api.post('/auth/reset-password', limit.tokenLimit, body(s.reset), auth.resetPassword);
api.post('/auth/verify-email', limit.tokenLimit, body(s.verifyEmail), auth.verifyEmail);
api.post('/auth/logout', requireUser, auth.logout);
api.post('/auth/logout-all', requireUser, auth.logoutAll);
api.post('/auth/resend-verification', limit.emailLimit, requireUser, auth.resendVerification);
api.get('/auth/me', requireUser, auth.me);
api.patch('/auth/me', requireUser, body(s.updateProfile), auth.updateProfile);
api.patch('/auth/preferences', requireUser, body(s.preferences), auth.updatePreferences);
api.post('/auth/change-password', limit.tokenLimit, requireUser, body(s.changePassword), auth.changePassword);

// ── Admin (separate accounts, cookie and permissions) ──
const a = Router();
a.post('/auth/login', ...limit.loginLimit, body(s.adminLogin), admin.login);
a.post('/auth/forgot-password', limit.otpSendLimit, body(s.otpEmail), adminPassword.forgotPassword);
a.post('/auth/forgot-password/resend-otp', limit.otpSendLimit, body(s.otpEmail), adminPassword.forgotPassword);
a.post('/auth/forgot-password/verify-otp', limit.otpVerifyLimit, body(s.otpCheck), adminPassword.verifyResetOtp);
a.post('/auth/reset-password', limit.tokenLimit, body(s.reset), adminPassword.resetPassword);
a.use(requireAdmin);
a.post('/auth/logout', admin.logout);
a.get('/auth/me', admin.me);
a.patch('/auth/me', body(s.admin.profile), admin.updateMe);
a.post('/auth/change-password', limit.tokenLimit, body(s.changePassword), admin.changePassword);
a.get('/overview', permit('overview.read'), admin.overview);
a.get('/activity', permit('overview.read'), list(), admin.listActivity);

a.get('/users', permit('users.read'), list(['active', 'inactive', 'suspended', 'no_subscription']), admin.listUsers);
a.get('/users/:id', permit('users.read'), id, admin.getUser);
a.patch('/users/:id', permit('users.write'), id, body(s.admin.userUpdate), admin.updateUser);
a.post('/users/:id/status', permit('users.write'), id, body(s.admin.userStatus), admin.setUserStatus);

a.get('/vehicles', permit('vehicles.read'), list(['active', 'inactive', 'removed']), admin.listVehicles);
a.get('/vehicles/:id', permit('vehicles.read'), id, admin.getVehicle);
a.get('/vehicles/:id/image', permit('vehicles.read'), id, admin.vehicleImage);
a.patch('/vehicles/:id', permit('vehicles.write'), id, body(s.vehicleUpdate), admin.updateVehicle);
a.post('/vehicles/:id/status', permit('vehicles.write'), id, body(s.admin.vehicleStatus), admin.setVehicleStatus);

a.get('/qr-codes', permit('qr.read'), list(QR_STATUSES), admin.listQrs);
a.get('/qr-codes/:id', permit('qr.read'), id, admin.getQr);
a.post('/qr-codes/:id/status', permit('qr.write'), id, body(s.admin.qrStatus), admin.setQrStatus);
a.post('/qr-codes/:id/regenerate', permit('qr.write'), id, body(s.admin.reason), admin.regenerateQr);

a.get('/plans', permit('subscriptions.read'), admin.listPlans);
a.post('/plans', permit('plans.write'), body(s.admin.plan), admin.createPlan);
a.put('/plans/:id', permit('plans.write'), id, body(s.admin.plan), admin.updatePlan);
a.get('/subscriptions', permit('subscriptions.read'), list(SUBSCRIPTION_STATUSES), admin.listSubscriptions);
a.post('/subscriptions/:id/renew', permit('subscriptions.write'), id, body(s.admin.extend), admin.extendSubscription);
a.post('/subscriptions/:id/suspend', permit('subscriptions.write'), id, body(s.admin.suspend), admin.suspendSubscription);
a.post('/subscriptions/:id/cancel', permit('subscriptions.write'), id, body(s.admin.reason), admin.cancelSubscription);

a.get('/payments', permit('payments.read'), list([...PAYMENT_STATUSES, 'needs_review']), admin.listPayments);
a.post('/payments/:id/refund', permit('payments.refund'), limit.paymentLimit, id, body(s.admin.refund), admin.refundPayment);
a.post('/payments/:id/reviewed', permit('payments.refund'), id, admin.clearReview);

a.get('/courier-orders', permit('courier.read'), list([...COURIER_STATUSES, 'open']), admin.listCourier);
a.get('/courier-orders/print', permit('courier.write'), limit.heavyLimit, validate({ query: s.admin.printCards }), admin.printCards);
a.get('/courier-orders/:id', permit('courier.read'), id, admin.getCourier);
a.patch('/courier-orders/:id', permit('courier.write'), id, body(s.admin.courier), admin.updateCourier);
a.post('/courier-orders/:id/book', permit('courier.write'), id, admin.bookCourier);

a.get('/contact-requests', permit('requests.read'), list(REQUEST_STATUSES), admin.listRequests);
a.get('/contact-requests/:id/deliveries', permit('requests.read'), id, admin.requestDeliveries);
a.patch('/contact-requests/:id', permit('requests.write'), id, body(z.object({ status: z.enum(['acknowledged', 'resolved']) })), admin.updateRequest);
a.get('/scans', permit('requests.read'), list(['shown', 'unavailable']), admin.listScans);
a.get('/notifications', permit('requests.read'), list(['queued', 'sending', 'sent', 'failed', 'skipped']), admin.listNotifications);

a.get('/reports/:name', permit('reports.read'), limit.heavyLimit, validate({ query: dateRange }), admin.report);
a.get('/settings', permit('settings.write'), admin.getSettingsPage);
a.put('/settings', permit('settings.write'), admin.updateSettings);
api.use('/admin', a);

// ── Owner: everything below needs a signed-in user ──
const o = Router();
o.use(requireUser);
o.get('/dashboard', owner.dashboard);

o.get('/vehicles', vehicle.list);
o.post('/vehicles', body(s.vehicleCreate), vehicle.create);
o.get('/vehicles/:id', id, vehicle.detail);
o.patch('/vehicles/:id', id, body(s.vehicleUpdate), vehicle.update);
o.delete('/vehicles/:id', id, vehicle.remove);
o.post('/vehicles/:id/activate', id, vehicle.activate);
o.post('/vehicles/:id/deactivate', id, vehicle.deactivate);
o.get('/vehicles/:id/image', id, vehicle.getImage);
o.put('/vehicles/:id/image', limit.heavyLimit, id, uploadImage, vehicle.setImage);
o.delete('/vehicles/:id/image', id, vehicle.deleteImage);

o.get('/subscriptions', owner.listSubscriptions);
o.post('/subscriptions/:id/cancel', id, owner.cancelSubscription);
o.post('/payments/orders', limit.paymentLimit, body(s.startPayment), owner.startPayment);
o.post('/payments/verify', limit.paymentLimit, body(s.verifyPayment), owner.verifyPayment);
o.get('/payments', list(PAYMENT_STATUSES), owner.listPayments);
o.get('/payments/:id', id, owner.getPayment);
o.post('/payments/:id/refresh', limit.paymentLimit, id, owner.refreshPayment);
o.post('/payments/:id/cancel', limit.paymentLimit, id, owner.cancelPayment);

o.get('/qr-codes', owner.listQrs);
o.post('/qr-codes', body(s.vehicleRef), owner.generateQr);
o.get('/qr-codes/:id', id, owner.getQr);
// No .png in the address: Hostinger's CDN rewrites image addresses and replaces the CORS headers with a wildcard.
o.get('/qr-codes/:id/image', limit.heavyLimit, id, owner.qrImage);
o.get('/qr-codes/:id/card.pdf', limit.heavyLimit, id, owner.qrCard);
o.post('/qr-codes/:id/activate', id, owner.activateQr);
o.post('/qr-codes/:id/deactivate', id, owner.deactivateQr);
o.post('/qr-codes/:id/regenerate', id, owner.regenerateQr);

o.get('/contact-requests', list(REQUEST_STATUSES), owner.listRequests);
o.patch('/contact-requests/:id', id, body(s.requestUpdate), owner.updateRequest);
o.post('/contact-requests/:id/block', id, owner.blockSender);
o.get('/notifications', list(), owner.listNotifications);
o.post('/notifications/read-all', owner.readNotifications);
o.get('/scans', list(), owner.listScans);

o.get('/courier-orders', owner.listCourier);
o.post('/courier-orders', body(s.vehicleRef), owner.createCourier);
o.get('/courier-orders/:id', id, owner.getCourier);
api.use(o);
