import multer from 'multer';
import { AppError } from '../utils/errors.js';
import { log } from '../utils/logger.js';

const DUPLICATES = {
  uq_users_email: ['email', 'An account with this email already exists.'],
  uq_users_mobile: ['mobile', 'An account with this mobile number already exists.'],
  uq_vehicles_live_registration: ['registration_number', 'This registration number is already registered. If it is your vehicle, contact support.'],
  uq_plans_code: ['code', 'A plan with this code already exists.'],
};

function normalise(error) {
  if (error instanceof AppError) return error;
  if (error?.code === 'ER_DUP_ENTRY') {
    const hit = Object.keys(DUPLICATES).find((k) => error.sqlMessage?.includes(k));
    if (hit) {
      const [field, message] = DUPLICATES[hit];
      return new AppError(409, 'DUPLICATE', message, { fields: { [field]: message } });
    }
    return new AppError(409, 'DUPLICATE', 'This record already exists.');
  }
  if (error instanceof multer.MulterError) {
    return new AppError(422, 'UPLOAD_REJECTED', error.code === 'LIMIT_FILE_SIZE' ? 'The image must be 5 MB or smaller.' : 'The upload was not accepted.');
  }
  if (error?.type === 'entity.parse.failed') return new AppError(400, 'BAD_JSON', 'The request body is not valid JSON.');
  if (error?.type === 'entity.too.large') return new AppError(413, 'TOO_LARGE', 'The request is too large.');
  return null;
}

export const notFoundHandler = (_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Endpoint not found.'));

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  const known = normalise(error);
  if (!known) log.error('request failed', { method: req.method, route: req.route?.path, error });
  if (res.headersSent) return res.destroy();
  const { status, code, message, details } = known ?? { status: 500, code: 'INTERNAL', message: 'Something went wrong on our side. Please try again.' };
  return res.status(status).json({ error: { code, message, ...details } });
}
