import { isTest } from '../config/env.js';

const serialise = (_key, value) => (value instanceof Error ? { message: value.message, code: value.code, stack: value.stack } : value);
const write = (level) => (message, data = {}) => {
  if (isTest && level !== 'error') return;
  console[level === 'error' ? 'error' : 'log'](JSON.stringify({ time: new Date().toISOString(), level, message, ...data }, serialise));
};
export const log = { info: write('info'), warn: write('warn'), error: write('error') };
