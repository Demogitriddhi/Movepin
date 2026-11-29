import "dotenv/config"; // load .env before anything reads process.env
import express from "express";
import cors from "cors";
import { connectDB } from "./config/database.js";
import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import vehicleRoutes from "./routes/vehicleRoutes.js";
import qrRoutes from "./routes/qrRoutes.js";
import publicRoutes from "./routes/publicRoutes.js";

const app = express();
// Requests from the website arrive through the Vite dev proxy on this computer;
// trust its X-Forwarded-For header so req.ip is the visitor's real address
app.set("trust proxy", "loopback");
const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is missing. Add it to server/.env");
  process.exit(1);
}

// The React site can be opened as localhost or 127.0.0.1; allow both
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((url) => url.trim())
  .flatMap((url) => [url, url.replace("localhost", "127.0.0.1")]);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/public", publicRoutes);

// Unknown API routes
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Any error thrown in a route ends up here
app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ success: false, message: "Account already exists" });
  }
  res.status(500).json({ success: false, message: "Something went wrong, please try again" });
});

connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
});
