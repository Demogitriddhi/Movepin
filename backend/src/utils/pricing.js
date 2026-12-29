/** Splits a plan's price into base, GST and total, in whole paise. The only place GST is calculated. */
export function priceOf({ price_paise: base, gst_rate_bps: rate }) {
  const gst = Math.round((base * rate) / 10_000);
  return { base_paise: base, gst_rate_bps: rate, gst_paise: gst, total_paise: base + gst };
}
export const withPrice = (plan) => ({ ...plan, ...priceOf(plan) });
