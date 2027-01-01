import { sendMail } from './mailService.js';

const EXPIRY = 'This OTP expires in 5 minutes and works only once. Never share it with anyone, including people who say they are from our team.';

export const sendRegistrationOtpEmail = (to, code) => sendMail({
  to,
  code,
  subject: 'Verify your email address',
  body: 'Thank you for registering. Enter this OTP on the registration page to verify your email address and create your account.',
  note: `${EXPIRY}\n\nIf you did not try to register, you can ignore this email. No account will be created.`,
});

export const sendLoginOtpEmail = (to, code) => sendMail({
  to,
  code,
  subject: 'Your login OTP',
  body: 'We received a request to log in to your account. Enter this OTP on the login page to continue.',
  note: `${EXPIRY}\n\nIf you did not try to log in, someone may know your password. Do not share this OTP, and change your password as soon as you can.`,
});

export const sendPasswordResetOtpEmail = (to, code) => sendMail({
  to,
  code,
  subject: 'Reset your password',
  body: 'We received a request to reset your password. Enter this OTP to choose a new one.',
  note: `${EXPIRY}\n\nIf you did not ask for this, you can ignore this email. Your password stays the same.`,
});

export const sendAdminPasswordResetOtpEmail = (to, code) => sendMail({
  to,
  code,
  subject: 'Reset your staff password',
  body: 'We received a request to reset the password of your staff account. Enter this OTP to choose a new one.',
  note: `${EXPIRY}\n\nIf you did not ask for this, you can ignore this email. Your password stays the same.`,
});
