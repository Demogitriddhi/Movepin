import express from "express";
import { getMyQrCodes, generateQrCodes, deleteQrCode, activateQrCode } from "../controllers/qrController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get("/", getMyQrCodes);
router.post("/", generateQrCodes);
router.delete("/:id", deleteQrCode);
router.post("/:token/activate", activateQrCode);

export default router;
