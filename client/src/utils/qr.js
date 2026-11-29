import QRCode from "qrcode";

// The address inside every QR. Set VITE_APP_URL in client/.env to the address phones can open
// (e.g. your computer's network IP while testing, or the real domain when live)
export const APP_URL = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, "");

export const qrUrl = (token) => `${APP_URL}/q/${token}`;

export const qrImage = (token, width = 240) =>
  QRCode.toDataURL(qrUrl(token), { width, margin: 1, errorCorrectionLevel: "M", color: { dark: "#04201d", light: "#ffffff" } });

// A printable sticker PNG: QR in the middle, "MOVEPIN" above and the code below
export const downloadSticker = async (token, label) => {
  const size = 600;
  const qr = new Image();
  qr.src = await qrImage(token, size - 80);
  await qr.decode();

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size + 150;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#04201d";
  ctx.textAlign = "center";
  ctx.font = "bold 44px sans-serif";
  ctx.fillText("MOVEPIN", size / 2, 62);
  ctx.drawImage(qr, 40, 90, size - 80, size - 80);
  ctx.font = "26px sans-serif";
  ctx.fillText("Scan to contact the vehicle owner", size / 2, size + 50);
  ctx.font = "bold 30px monospace";
  ctx.fillText(label, size / 2, size + 100);

  const link = document.createElement("a");
  link.download = `movepin-${label}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
};
