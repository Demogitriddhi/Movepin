import { query } from '../config/db.js';

/**
 * Paginated list. `where` is an array of [sql, ...params]; every SQL fragment is written
 * in code, never taken from a request.
 */
export async function paginate({ select, from, where = [], order, page, limit }) {
  const clause = where.length ? `WHERE ${where.map(([sql]) => `(${sql})`).join(' AND ')}` : '';
  const params = where.flatMap(([, ...values]) => values);
  const [items, [{ total }]] = await Promise.all([
    query(`SELECT ${select} FROM ${from} ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]),
    query(`SELECT COUNT(*) AS total FROM ${from} ${clause}`, params),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

export const like = (value) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;
