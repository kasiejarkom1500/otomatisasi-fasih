import fs from 'node:fs';

const defaultTimeout = 30_000;

export async function runFlow(page, flowPath) {
  if (!fs.existsSync(flowPath)) {
    console.log(`No flow file found at ${flowPath}. Skipping pre-approve steps.`);
    return;
  }

  const steps = JSON.parse(fs.readFileSync(flowPath, 'utf8'));

  if (!Array.isArray(steps)) {
    throw new Error('flow.json must contain an array of steps.');
  }

  for (const [index, step] of steps.entries()) {
    await runStep(page, step, index + 1);
  }
}

async function runStep(page, step, number) {
  const label = step.name ? ` (${step.name})` : '';
  console.log(`Step ${number}: ${step.action}${label}`);

  switch (step.action) {
    case 'goto':
      await page.goto(required(step, 'url'), {
        waitUntil: step.waitUntil ?? 'domcontentloaded',
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'click':
      await locator(page, step).click({
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'fill':
      await locator(page, step).fill(required(step, 'value'), {
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'press':
      await locator(page, step).press(required(step, 'key'), {
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'select':
      await locator(page, step).selectOption(required(step, 'value'), {
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'check':
      await locator(page, step).check({
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'waitForSelector':
      await page.locator(required(step, 'selector')).first().waitFor({
        state: step.state ?? 'visible',
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'waitForURL':
      await page.waitForURL(required(step, 'url'), {
        timeout: step.timeout ?? defaultTimeout
      });
      break;

    case 'wait':
      await page.waitForTimeout(requiredNumber(step, 'ms'));
      break;

    default:
      throw new Error(`Unsupported flow action: ${step.action}`);
  }
}

function locator(page, step) {
  return page.locator(required(step, 'selector')).first();
}

function required(step, key) {
  if (!step[key]) {
    throw new Error(`Flow step with action "${step.action}" is missing "${key}".`);
  }

  return step[key];
}

function requiredNumber(step, key) {
  const value = Number(step[key]);

  if (!Number.isFinite(value)) {
    throw new Error(`Flow step with action "${step.action}" needs numeric "${key}".`);
  }

  return value;
}
