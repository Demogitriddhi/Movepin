import jwt from "jsonwebtoken";
import User from "../models/User.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

const validateRegister = ({ name, email, phone, password, confirmPassword }) => {
  const errors = {};
  if (!name || name.trim().length < 2) errors.name = "Please enter your full name";
  else if (name.trim().length > 50) errors.name = "Name cannot exceed 50 characters";
  if (!email || !EMAIL_REGEX.test(email.trim())) errors.email = "Please enter a valid email address";
  if (!phone || !/^\d{10}$/.test(phone.replace(/\s/g, ""))) errors.phone = "Phone number must be 10 digits";
  if (!password || password.length < 8) errors.password = "Password must be at least 8 characters";
  else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) errors.password = "Use at least one letter and one number";
  if (confirmPassword !== undefined && confirmPassword !== password) errors.confirmPassword = "Passwords do not match";
  return errors;
};

// POST /api/auth/register
export const register = async (req, res) => {
  const body = { ...req.body, phone: (req.body.phone || "").replace(/\s/g, "") };

  const errors = validateRegister(body);
  if (Object.keys(errors).length) {
    return res.status(400).json({ success: false, message: "Please fix the errors below", errors });
  }

  const taken = await User.existsByEmailOrPhone(body.email, body.phone);
  if (taken.email || taken.phone) {
    const conflictErrors = {};
    if (taken.email) conflictErrors.email = "This email is already registered";
    if (taken.phone) conflictErrors.phone = "This phone number is already registered";
    return res.status(409).json({ success: false, message: "Account already exists", errors: conflictErrors });
  }

  const user = await User.create(body);
  res.status(201).json({ success: true, message: "Account created successfully", user, token: createToken(user) });
};

// POST /api/auth/login
export const login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Email and password are required" });
  }

  const user = await User.findByEmailWithPassword(email);
  const passwordOk = user && (await User.comparePassword(password, user.password));

  // Same message for both cases so nobody can find out which emails are registered
  if (!passwordOk) {
    return res.status(401).json({ success: false, message: "Invalid email or password" });
  }

  if (!user.is_active) {
    return res.status(403).json({ success: false, message: "Your account has been disabled" });
  }

  await User.updateLastLogin(user.id);
  const safeUser = await User.findById(user.id);
  res.json({ success: true, message: "Logged in successfully", user: safeUser, token: createToken(safeUser) });
};

// GET /api/auth/me  (requires a token)
export const getMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};
