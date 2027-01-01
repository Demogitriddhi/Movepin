import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import { qrMatrix } from './qrService.js';
import { getSettings } from './settingsService.js';

const require = createRequire(import.meta.url);
const font = (family, file) => require.resolve(`@expo-google-fonts/${family}/${file}`);
const FONTS = {
  display: font('barlow-semi-condensed', '700Bold/BarlowSemiCondensed_700Bold.ttf'),
  label: font('barlow-semi-condensed', '600SemiBold/BarlowSemiCondensed_600SemiBold.ttf'),
  text: font('barlow', '500Medium/Barlow_500Medium.ttf'),
};
const mm = (value) => (value * 72) / 25.4;
const CARD = { width: mm(95), height: mm(138) };
const NAVY = '#0B1626';
const YELLOW = '#ffd21f';

/** Draws the QR as vector squares, so it stays sharp at any print size. */
function drawQr(doc, qr, x, y, size) {
  const { data, size: count } = qrMatrix(qr);
  const cell = size / count;
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!data[row * count + col]) continue;
      let run = 1;
      while (col + run < count && data[row * count + col + run]) run += 1;
      doc.rect(x + col * cell, y + row * cell, run * cell + 0.05, cell + 0.05);
      col += run - 1;
    }
  }
  doc.fill(NAVY);
}

function drawCard(doc, qr, brand, bleed) {
  const { width: W, height: H } = CARD;
  doc.save().translate(bleed, bleed);
  doc.rect(-bleed, -bleed, W + bleed * 2, H + bleed * 2).fill(NAVY);

  // Kerb stripes: the parking marking that runs through the whole identity.
  const bandTop = H - mm(9);
  doc.save().rect(-bleed, bandTop, W + bleed * 2, mm(9) + bleed).clip().rect(-bleed, bandTop, W + bleed * 2, mm(9) + bleed).fill(YELLOW);
  for (let x = -mm(20); x < W + mm(20); x += mm(9)) {
    doc.polygon([x, H + bleed], [x + mm(4.5), H + bleed], [x + mm(4.5) + mm(9) + bleed, bandTop], [x + mm(9) + bleed, bandTop]);
  }
  doc.fill(NAVY).restore();

  const pad = mm(8);
  doc.font('label').fontSize(11).fillColor(YELLOW).text(brand, pad, mm(7), { lineBreak: false });
  doc.font('display').fontSize(31).fillColor('#FFFFFF').text('Am I in your way?', pad, mm(12.5), { lineBreak: false });
  doc.font('text').fontSize(10.5).fillColor('#C9D3E0').text('Scan to send me a message. You do not need an app or an account.', pad, mm(26), { width: W - pad * 2, lineGap: 1 });

  const panel = mm(66);
  const px = (W - panel) / 2;
  const py = mm(39);
  doc.roundedRect(px, py, panel, panel, mm(4)).fill('#FFFFFF');
  drawQr(doc, qr, px + mm(7), py + mm(7), panel - mm(14));

  const y = py + panel + mm(4.5);
  doc.font('label').fontSize(9.5).fillColor('#FFFFFF').text('Point your phone camera at the code and tap the link.', pad, y, { width: W - pad * 2, align: 'center' });
  doc.font('label').fontSize(8).fillColor('#93A4BA').text('VEHICLE REFERENCE', pad, y + mm(6.6), { width: W - pad * 2, align: 'center', characterSpacing: 0.6 });
  doc.font('display').fontSize(13).fillColor(YELLOW).text(qr.reference, pad, y + mm(10), { width: W - pad * 2, align: 'center', characterSpacing: 1 });
  doc.restore();
}

/** One page per QR. `print` adds a 3 mm bleed and a trim box for the printer. */
export async function cardPdf(qrs, { print = false } = {}) {
  const brand = (await getSettings())['website.brand_name'];
  const bleed = print ? mm(3) : 0;
  const size = [CARD.width + bleed * 2, CARD.height + bleed * 2];
  const doc = new PDFDocument({ autoFirstPage: false, margin: 0, info: { Title: `${brand} vehicle card` } });
  for (const [name, file] of Object.entries(FONTS)) doc.registerFont(name, file);
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  for (const qr of qrs) {
    doc.addPage({ size, margin: 0 });
    if (print) doc.page.dictionary.data.TrimBox = [bleed, bleed, bleed + CARD.width, bleed + CARD.height];
    drawCard(doc, qr, brand, bleed);
  }
  doc.end();
  return done;
}
