-- Prices split into base + GST, terms counted in exact days, and a status for abandoned checkouts.
-- Existing rows keep their totals: they are recorded as base price with no GST.
ALTER TABLE subscription_plans
  MODIFY COLUMN price_paise INT UNSIGNED NOT NULL COMMENT 'Base price, before GST',
  ADD COLUMN gst_rate_bps SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Hundredths of a percent: 1800 = 18%' AFTER price_paise,
  ADD COLUMN duration_days SMALLINT UNSIGNED NOT NULL DEFAULT 365 AFTER duration_months;
UPDATE subscription_plans SET duration_days = ROUND(duration_months * 365 / 12), updated_at = updated_at;
ALTER TABLE subscription_plans DROP COLUMN duration_months;

ALTER TABLE payments
  MODIFY COLUMN status ENUM('pending','paid','failed','cancelled','refund_pending','partially_refunded','refunded') NOT NULL DEFAULT 'pending',
  MODIFY COLUMN amount_paise INT UNSIGNED NOT NULL COMMENT 'Total charged: base + GST',
  ADD COLUMN base_paise INT UNSIGNED NOT NULL DEFAULT 0 AFTER amount_paise,
  ADD COLUMN gst_rate_bps SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER base_paise,
  ADD COLUMN gst_paise INT UNSIGNED NOT NULL DEFAULT 0 AFTER gst_rate_bps,
  ADD COLUMN duration_days SMALLINT UNSIGNED NOT NULL DEFAULT 365 AFTER duration_months;
UPDATE payments SET base_paise = amount_paise, duration_days = ROUND(duration_months * 365 / 12), updated_at = updated_at;
ALTER TABLE payments
  DROP COLUMN duration_months,
  ADD CONSTRAINT chk_payments_total CHECK (amount_paise = base_paise + gst_paise);

-- The launch plan. It is ordinary data: change it under Admin > Subscriptions > Plans and prices.
INSERT INTO subscription_plans (code, name, description, price_paise, gst_rate_bps, duration_days, is_active)
SELECT 'annual', 'Annual', 'One vehicle for 365 days: QR code, printed card and contact alerts.', 36500, 1800, 365, 1 FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM subscription_plans WHERE code = 'annual');
