// Generates the attendee QR code for the deployed public URL.
// Usage: pnpm qr https://your-deployed-url.example   (or set VITE_PUBLIC_APP_URL in .env)
import QRCode from 'qrcode';
import { writeFileSync } from 'node:fs';
const url = process.argv[2] || process.env.VITE_PUBLIC_APP_URL;
if (!url || !/^https:\/\//.test(url)) {
  console.error('Provide the verified HTTPS deployment URL: pnpm qr https://…  (QR codes are only generated for real, verified URLs)');
  process.exit(1);
}
const out = process.argv[3] || 'wealth-compass-qr.png';
await QRCode.toFile(out, url, { width: 1024, margin: 2, color: { dark: '#101D30', light: '#FFFFFF' }, errorCorrectionLevel: 'H' });
const svg = await QRCode.toString(url, { type: 'svg', margin: 2, color: { dark: '#101D30', light: '#FFFFFF' }, errorCorrectionLevel: 'H' });
writeFileSync(out.replace(/\.png$/, '.svg'), svg);
console.log(`QR for ${url} written to ${out} and ${out.replace(/\.png$/, '.svg')}`);
