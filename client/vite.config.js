import os from "os";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const PORT = 5173;

// This computer's Wi-Fi/LAN address (e.g. 192.168.29.55), so phones on the same network can open the site
const lanAddress = () => {
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const net of nets || []) {
      if (net.family === "IPv4" && !net.internal) return net.address;
    }
  }
  return "localhost";
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  // While developing, QR codes point to the LAN address so a phone can scan them.
  // Set VITE_APP_URL in client/.env to override it (e.g. your real domain when the site is live).
  const appUrl = env.VITE_APP_URL || (mode === "development" ? `http://${lanAddress()}:${PORT}` : "");

  return {
    plugins: [react()],
    define: {
      "import.meta.env.VITE_APP_URL": JSON.stringify(appUrl),
    },
    server: {
      port: PORT,
      // Listen on the network too, not just this computer, so phones can open it
      host: true,
      // The browser calls /api on this same address; Vite passes it on to the backend.
      // So a phone never needs to reach localhost:5000 itself.
      proxy: {
        // xfwd: pass the visitor's IP on to the backend (used to limit public form spam)
        "/api": { target: "http://localhost:5000", xfwd: true },
      },
    },
  };
});
