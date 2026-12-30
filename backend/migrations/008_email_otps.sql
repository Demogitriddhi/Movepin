-- One-time codes for confirming an email at registration and for resetting a password.
-- auth_tokens cannot hold these: it needs a user, and at registration there is none yet.
-- One row per email and purpose: a new code replaces the old one, so an earlier code stops working at once.
CREATE TABLE email_otps (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purpose ENUM('registration','password_reset') NOT NULL,
  email VARCHAR(190) NOT NULL,
  code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT 'Keyed hash; cleared once the code is used',
  expires_at DATETIME NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Wrong tries against the current code',
  sent_at DATETIME NULL,
  send_count SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Codes sent since window_started_at',
  window_started_at DATETIME NULL,
  verified_at DATETIME NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT 'Proof of a correct code, needed for the final step',
  token_expires_at DATETIME NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_email_otps_purpose_email (purpose, email),
  UNIQUE KEY uq_email_otps_token (token_hash),
  KEY idx_email_otps_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
