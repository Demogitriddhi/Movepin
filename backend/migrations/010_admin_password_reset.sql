-- Password reset codes for staff. A separate purpose, because an owner and a staff member may share an email address:
-- a code for one account must never reset the other. Only the list of purposes grows; no row changes.
ALTER TABLE email_otps
  MODIFY purpose ENUM('registration','password_reset','login','admin_login','admin_password_reset') NOT NULL;
