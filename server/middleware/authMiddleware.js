import jwt from "jsonwebtoken";
import User from "../models/User.js";

// For pages anyone can open: sets req.user when a valid token is sent, otherwise req.user = null
export const optionalAuth = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  req.user = null;
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && user.is_active) req.user = user;
    } catch {
      // Expired or invalid token: carry on as a visitor
    }
  }
  next();
};

// Allows the request only if it has a valid "Authorization: Bearer <token>" header
export const protect = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ success: false, message: "Please log in to continue" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: "Account not found or disabled" });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Session expired, please log in again" });
  }
};
