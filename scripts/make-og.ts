import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchCdp } from './lib/cdp.ts';

const cdp = await launchCdp(9355, 'macro-og-profile');

await cdp.send('Runtime.enable');
await cdp.send('Page.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 1200,
  height: 630,
  deviceScaleFactor: 1,
  mobile: false,
});

// The OG image is the launch banner at 1200x630; edit that source, then run this script.
const template = 'assets/banners/launch/src/og-image-1200x630.html';
const fileUrl = pathToFileURL(resolve(template)).href;
await cdp.send('Page.navigate', { url: fileUrl });
await Bun.sleep(800);
// The banner loads web fonts and the dithered backdrop: wait for both before the screenshot.
await cdp.send('Runtime.evaluate', {
  expression: 'Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))])',
  awaitPromise: true,
});
await Bun.sleep(300);

const shot = await cdp.send('Page.captureScreenshot', {
  format: 'png',
  clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 },
});
await cdp.close();

const png = Buffer.from(shot.data, 'base64');
const out1 = resolve('web/landing/public/og-image.png');
writeFileSync(out1, png);
console.log('Generated OG image at:', out1);
// Also refresh an existing build, so it does not have to be rebuilt to pick the image up.
if (existsSync(resolve('web/dist'))) writeFileSync(resolve('web/dist/og-image.png'), png);
