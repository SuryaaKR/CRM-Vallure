/** Small UI helpers shared across smoke flows. */

export async function fillLabeled(scope, labelRe, value) {
  const label = scope.locator('label').filter({ hasText: labelRe }).first();
  await label.waitFor({ state: 'visible', timeout: 15000 });
  const input = label.locator('xpath=following-sibling::*[self::input or self::textarea][1]');
  if (await input.count()) {
    await input.fill(value);
    return;
  }
  await label.locator('xpath=..').locator('input, textarea').first().fill(value);
}

export async function bodyText(page) {
  return page.locator('body').innerText();
}

export async function clickFirst(page, locators, timeout = 5000) {
  for (const loc of locators) {
    const el = typeof loc === 'string' ? page.locator(loc) : loc;
    if (await el.count()) {
      await el.first().click({ timeout }).catch(() => {});
      return true;
    }
  }
  return false;
}

export async function waitSettled(page, ms = 2000) {
  await page.waitForTimeout(ms);
}
