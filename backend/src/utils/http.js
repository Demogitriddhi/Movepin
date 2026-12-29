/** JSON request to an external provider with a timeout. Errors carry `status` (undefined = no answer). */
export async function requestJson(url, { method = 'GET', headers = {}, body, form, timeoutMs = 15_000 } = {}) {
  const response = await fetch(url, {
    method,
    headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }), ...headers },
    body: form ? new URLSearchParams(form) : body && JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { /* non-JSON error page */ }
  if (!response.ok) {
    const error = new Error(data?.error?.description ?? data?.error?.message ?? data?.message ?? `Provider returned HTTP ${response.status}`);
    error.status = response.status;
    error.providerCode = data?.error?.code;
    throw error;
  }
  return data;
}
export const basicAuth = (user, password) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
