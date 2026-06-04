import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { chromium } from 'playwright';
import { config, requireApproveUrl } from './config.js';

requireApproveUrl();

const browser = await chromium.launch({
  headless: false
});

const context = await browser.newContext();
const page = await context.newPage();

await page.goto(config.approveUrl, {
  waitUntil: 'domcontentloaded'
});

console.log('Browser opened. Log in manually, then return here and press Enter.');

const rl = readline.createInterface({ input, output });
await rl.question('Press Enter after login is complete...');
rl.close();

await context.storageState({
  path: config.authStatePath
});

await browser.close();

console.log(`Saved login session to ${config.authStatePath}`);
