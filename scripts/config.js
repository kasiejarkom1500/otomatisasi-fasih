import fs from 'node:fs';
import path from 'node:path';

const envFile = path.resolve('.env');

if (fs.existsSync(envFile)) {
  const lines = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
      continue;
    }

    const [key, ...valueParts] = trimmed.split('=');
    const value = valueParts.join('=').trim().replace(/^["']|["']$/g, '');

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

export const config = {
  approveUrl: process.env.APPROVE_URL,
  approveButtonSelector: process.env.APPROVE_BUTTON_SELECTOR ?? 'button:has-text("Approve")',
  confirmButtonSelector: process.env.CONFIRM_BUTTON_SELECTOR ?? '',
  maxApprovals: Number(process.env.MAX_APPROVALS ?? '0'),
  directDataUrl: process.env.DIRECT_DATA_URL ?? '',
  dataPage: process.env.DATA_PAGE ?? '1',
  timeoutMs: Number(process.env.TIMEOUT_MS ?? '120000'),
  debugKeepOpen: String(process.env.DEBUG_KEEP_OPEN ?? 'false').toLowerCase() === 'true',
  headless: String(process.env.HEADLESS ?? 'false').toLowerCase() === 'true',
  authStatePath: path.resolve('auth-state.json'),
  flowPath: path.resolve(process.env.FLOW_FILE ?? 'flow.json'),
  noteligibleLink: process.env.NOT_ELIGIBLE_LINK,
};

export function requireApproveUrl() {
  if (!config.approveUrl) {
    throw new Error('APPROVE_URL is required. Copy .env.example to .env and set the real website URL.');
  }
}

export function requirenotEligibleLink() {
  if (!config.noteligibleLink) {
    throw new Error('NOT_ELIGIBLE_LINK is required. Copy .env.example to .env and set the real not eligible link URL.');
  }
}
