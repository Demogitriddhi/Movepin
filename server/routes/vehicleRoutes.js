import express from "express";
import {
  getMyVehicles,
  getVehicle,
  createVehicle,
  updateVehicle,
  setVehicleStatus,
  deleteVehicle,
} from "../controllers/vehicleController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// Every vehicle route needs a logged-in user
router.use(protect);

router.get("/", getMyVehicles);
router.post("/", createVehicle);
router.get("/:id", getVehicle);
router.patch("/:id", updateVehicle);
router.patch("/:id/status", setVehicleStatus);
router.delete("/:id", deleteVehicle);

export default router;
