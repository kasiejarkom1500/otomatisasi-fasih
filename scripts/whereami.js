import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { config, requireApproveUrl } from './config.js';

requireApproveUrl();

if (!fs.existsSync(config.authStatePath)) {
  throw new Error('auth-state.json was not found. Run `npm run login` first.');
}

const browser = await chromium.launch({
  headless: false
});

const context = await browser.newContext({
  storageState: config.authStatePath
});

const page = await context.newPage();

await page.goto(config.approveUrl, {
  waitUntil: 'domcontentloaded'
});

console.log('Use the browser manually until you reach the page before approval.');
console.log('Then return here and press Enter. The script will print the current URL and page title.');

const rl = readline.createInterface({ input, output });
await rl.question('Press Enter when ready...');
rl.close();

console.log(`Title: ${await page.title()}`);
console.log(`URL: ${page.url()}`);

await browser.close();
