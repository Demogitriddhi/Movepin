import express from "express";
import {
  scanQrCode,
  activateQrCode,
  verifyEditPin,
  getVehicleForEdit,
  updateVehicleWithPin,
} from "../controllers/qrController.js";
import { createPublicVehicle } from "../controllers/vehicleController.js";
import { optionalAuth } from "../middleware/authMiddleware.js";
import { rateLimit } from "../middleware/rateLimit.js";

// No login needed: opened by anyone who scans a sticker or uses the website's form.
// Logged-in owners are recognised (optionalAuth); owners without an account use their edit PIN.
const router = express.Router();

const TEN_MIN = 10 * 60 * 1000;
const saveLimit = rateLimit({ max: 5, windowMs: TEN_MIN, message: "Too many vehicles registered from here. Please try again in a few minutes." });
const pinLimit = rateLimit({ max: 8, windowMs: TEN_MIN, message: "Too many PIN attempts. Please try again in 10 minutes." });

router.get("/qr/:token", optionalAuth, scanQrCode);

// Fill the form on a new (inactive) QR to activate it
router.post("/qr/:token/activate", saveLimit, optionalAuth, activateQrCode);

// Owner without an account: PIN -> edit pass -> view / change their details
router.post("/qr/:token/verify-pin", pinLimit, verifyEditPin);
router.get("/qr/:token/edit", getVehicleForEdit);
router.put("/qr/:token/edit", updateVehicleWithPin);

// Website "Register Vehicle" form: saves the vehicle and creates an active QR for it
router.post("/vehicles", saveLimit, createPublicVehicle);

export default router;
