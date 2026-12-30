import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { tooMany } from '../utils/errors.js';

const limiter = (minutes, limit, keyGenerator) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(keyGenerator && { keyGenerator }),
    handler: (_req, _res, next) => next(tooMany()),
  });

const accountKey = (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.identifier ?? req.body?.email ?? '').toLowerCase().slice(0, 190)}`;

export const globalLimit = limiter(1, 300);
export const loginLimit = [limiter(15, 60), limiter(15, 10, accountKey)];
export const registerLimit = limiter(60, 10);
export const emailLimit = limiter(60, 5, accountKey);
export const otpSendLimit = limiter(60, 20);
export const otpVerifyLimit = limiter(15, 30);
export const tokenLimit = limiter(15, 30);
export const scanLimit = limiter(1, 30);
export const contactLimit = limiter(10, 10);
export const statusLimit = limiter(1, 60);
export const paymentLimit = limiter(10, 40);
export const heavyLimit = limiter(1, 30);
