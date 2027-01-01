import { resetAdminPassword, sendAdminResetOtp, verifyAdminResetOtp } from '../services/adminPasswordService.js';
import { OTP_TIMING } from '../services/otpService.js';

export async function forgotPassword(req, res) {
  await sendAdminResetOtp(req.valid.body.email);
  res.json({ message: 'If a staff account uses that email, a 6-digit OTP is on its way.', ...OTP_TIMING });
}
export async function verifyResetOtp(req, res) {
  res.json({ reset_token: await verifyAdminResetOtp(req.valid.body.email, req.valid.body.otp) });
}
export async function resetPassword(req, res) {
  await resetAdminPassword(req.valid.body.token, req.valid.body.password, req.ip);
  res.json({ message: 'Your password has been changed successfully.' });
}
