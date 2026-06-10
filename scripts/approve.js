import fs from 'node:fs';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { chromium } from 'playwright';
import { config, requireApproveUrl } from './config.js';

requireApproveUrl();

if (!fs.existsSync(config.authStatePath)) {
  throw new Error('auth-state.json was not found. Run `npm run login` first.');
}

const browser = await chromium.launch({
  headless: config.headless
});

const context = await browser.newContext({
  storageState: config.authStatePath,
  viewport: {
    width: 1432,
    height: 768
  }
});

const page = await context.newPage();
page.setDefaultTimeout(config.timeoutMs);
page.setDefaultNavigationTimeout(config.timeoutMs);
let approvedCount = 0;
const approvedItems = [];
let stopReason = '';

try {
  await gotoSlow(page, 'https://fasih-sm.bps.go.id/survey-collection/survey');

  const newVersionLink = page.getByRole('link', { name: 'beralih ke versi terbaru.' });
  if (await newVersionLink.isVisible().catch(() => false)) {
    await newVersionLink.click();
  }

  if (config.directDataUrl) {
    await gotoSlow(page, config.directDataUrl);
  }

  if (!config.directDataUrl || !(await waitForDataTableVisible(page))) {
    await openDataPageFromSurveyList(page);
    await applySubmittedByPencacahFilter(page);
  }

  while (!config.maxApprovals || approvedCount < config.maxApprovals) {
    await waitForDataTable(page);
    await printDebugState(page);

    const identityLink = getFirstIdentityLink(page);

    if (!(await identityLink.isVisible().catch(() => false))) {
      await debugNoRows(page);
      console.log('No submitted rows found. Stopping.');
      stopReason = 'no submitted rows found';
      break;
    }

    const identityText = await identityLink.innerText();
    const trimmedIdentityText = identityText.trim();
    console.log(`Opening item ${approvedCount + 1}: ${trimmedIdentityText}`);
    await identityLink.click();

    const reviewButton = page.getByRole('button', { name: 'Review' });
    await reviewButton.waitFor({ state: 'visible', timeout: config.timeoutMs });

    const popupPromise = page.waitForEvent('popup');
    await reviewButton.click();

    const reviewPage = await popupPromise;
    reviewPage.setDefaultTimeout(config.timeoutMs);
    reviewPage.setDefaultNavigationTimeout(config.timeoutMs);
    await reviewPage.waitForLoadState('domcontentloaded', { timeout: config.timeoutMs }).catch(() => {});
    await approveReviewPage(reviewPage);
    await reviewPage.close();

    approvedCount += 1;
    approvedItems.push(trimmedIdentityText);
    console.log(`Confirmed item ${approvedCount}: ${trimmedIdentityText}`);

    await page.bringToFront();
    await page.reload({ waitUntil: 'commit', timeout: config.timeoutMs }).catch(() => {});
    await page.waitForLoadState('domcontentloaded', { timeout: config.timeoutMs }).catch(() => {});
    await applySubmittedByPencacahFilter(page);
  }

  if (!stopReason && config.maxApprovals && approvedCount >= config.maxApprovals) {
    stopReason = `reached MAX_APPROVALS=${config.maxApprovals}`;
  }

  console.log(`Approve flow completed. Reason: ${stopReason || 'loop ended'}. Total confirmed: ${approvedCount}`);
  console.log('Confirmed identities:');
  console.log(approvedItems.length ? approvedItems.map((item) => `- ${item}`).join('\n') : '- none');
} catch (error) {
  console.error(error);
  await debugNoRows(page);
} finally {
  if (config.debugKeepOpen && !config.headless) {
    await pauseBeforeClose(page);
  }

  await browser.close();
}

async function applySubmittedByPencacahFilter(page) {
  const url = new URL(page.url());
  url.searchParams.set('page', config.dataPage);
  url.searchParams.set('perPage', '10');
  url.searchParams.set('status', 'SUBMITTED BY Pencacah');

  await gotoSlow(page, url.toString());
  await page.waitForLoadState('networkidle').catch(() => {});
}

async function openDataPageFromSurveyList(page) {
  await gotoSlow(page, 'https://fasih-sm.bps.go.id/app/surveys?page=0&perPage=10&layout=list');

  await page.getByRole('tab', { name: 'Pencacahan' }).click();
  await page.getByRole('link', { name: 'GC PBI 2026 [TAHAP 2] -' }).click();
  await page.getByRole('link', { name: '01 April 2026 - 04 Juni 2026' }).click();
  await page.getByRole('link', { name: 'Data', exact: true }).click();
}

async function gotoSlow(page, url) {
  console.log(`Opening ${url}`);
  await page.goto(url, {
    waitUntil: 'commit',
    timeout: config.timeoutMs
  });

  await page.waitForLoadState('domcontentloaded', {
    timeout: config.timeoutMs
  }).catch(() => {});
}

function getFirstIdentityLink(page) {
  return page
    .locator('span')
    .filter({ hasText: /^\s*\d{10,}\s*-\s*\d+\s*$/ })
    .first();
}

async function waitForDataTable(page) {
  await page.getByText('Kode Identitas', { exact: true }).waitFor({
    state: 'visible',
    timeout: config.timeoutMs
  });

  await page.waitForFunction(() => {
    const text = document.body.innerText;
    return /\d{10,}\s*-\s*\d+/.test(text) || /tidak ada data|no data|data tidak ditemukan/i.test(text);
  }, null, { timeout: config.timeoutMs }).catch(() => {});
}

async function isDataTableVisible(page) {
  return page.getByText('Kode Identitas', { exact: true }).isVisible().catch(() => false);
}

async function waitForDataTableVisible(page) {
  console.log('Waiting for direct data table...');

  const visible = await page.getByText('Kode Identitas', { exact: true }).waitFor({
    state: 'visible',
    timeout: config.timeoutMs
  }).then(() => true).catch(() => false);

  if (!visible) {
    console.log('Direct data table did not appear. Falling back to normal navigation.');
  }

  return visible;
}

async function debugNoRows(page) {
  await page.screenshot({ path: 'no-submitted-rows.png', fullPage: true });

  const visibleText = await page.locator('body').innerText().catch(() => '');
  fs.writeFileSync('no-submitted-rows.txt', visibleText);
}

async function printDebugState(page) {
  console.log(`Current URL: ${page.url()}`);

  const rawCount = await page.locator('span').count();
  const identityCount = await page
    .locator('span')
    .filter({ hasText: /^\s*\d{10,}\s*-\s*\d+\s*$/ })
    .count();

  console.log(`span count: ${rawCount}`);
  console.log(`identity-code match count: ${identityCount}`);

  const samples = await page.locator('span').evaluateAll((nodes) =>
    nodes
      .filter((node) => /^\s*\d{10,}\s*-\s*\d+\s*$/.test(node.textContent ?? ''))
      .slice(0, 10)
      .map((node) => ({
      text: node.textContent?.trim(),
      dataRawK: node.getAttribute('data-raw-k'),
      className: node.getAttribute('class')
    }))
  );

  console.log('First identity-code span samples:');
  console.log(JSON.stringify(samples, null, 2));
  console.log('Need to find a visible span with text like "1506050005000000 - 8".');
}

async function pauseBeforeClose(page) {
  console.log('DEBUG_KEEP_OPEN=true. Browser will stay open for inspection.');
  console.log(`Current URL: ${page.url()}`);
  console.log('Press Enter in this terminal to close the browser.');

  const rl = readline.createInterface({ input, output });
  await rl.question('');
  rl.close();
}

async function approveReviewPage(page) {
  page.setDefaultTimeout(config.timeoutMs);
  page.setDefaultNavigationTimeout(config.timeoutMs);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('button').filter({ hasText: /^$/ }).nth(3).click();
  await page.getByRole('button', { name: 'Konfirmasi' }).click();
  await page.waitForLoadState('networkidle').catch(() => {});
}

async function clickMenuItem(page, menuItemName) {
  const menuItem = page.getByRole('menuitem', { name: menuItemName });

  if (await menuItem.isVisible().catch(() => false)) {
    await menuItem.click();
    return;
  }

  const preferredButtons = [
    page.getByRole('button', { name: /status/i }),
    page.getByRole('button', { name: /submitted/i }),
    page.getByRole('button', { name: /semua/i }),
    page.getByRole('button', { name: /filter/i })
  ];

  for (const button of preferredButtons) {
    if (await tryOpenMenuAndClick(button, menuItem)) {
      return;
    }
  }

  const buttons = page.getByRole('button');
  const count = await buttons.count();

  for (let index = 0; index < count; index += 1) {
    if (await tryOpenMenuAndClick(buttons.nth(index), menuItem)) {
      return;
    }
  }

  await page.screenshot({ path: 'filter-not-found.png', fullPage: true });
  throw new Error(`Could not find menu item "${menuItemName}". Saved screenshot to filter-not-found.png.`);
}

async function tryOpenMenuAndClick(button, menuItem) {
  if (!(await button.isVisible().catch(() => false))) {
    return false;
  }

  await button.click({ timeout: 3_000 }).catch(() => {});

  if (await menuItem.isVisible().catch(() => false)) {
    await menuItem.click();
    return true;
  }

  return false;
}

async function clickVisibleText(page, text) {
  const candidates = [
    page.getByRole('menuitem', { name: text }),
    page.getByRole('option', { name: text }),
    page.getByRole('button', { name: text }),
    page.getByText(text)
  ];

  for (const candidate of candidates) {
    const first = candidate.first();

    if (await first.isVisible().catch(() => false)) {
      await first.click();
      return;
    }
  }

  await page.screenshot({ path: 'submitted-filter-not-found.png', fullPage: true });
  throw new Error(`Could not click "${text}". Saved screenshot to submitted-filter-not-found.png.`);
}
