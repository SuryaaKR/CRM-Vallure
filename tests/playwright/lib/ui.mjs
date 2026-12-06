/** Small UI helpers shared across smoke flows. */

/** Fill a controlled React input so onChange state updates (plain fill can miss). */
export async function setReactInput(locator, value) {
  await locator.evaluate((el, v) => {
    const proto = el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    setter?.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

export async function fillLabeled(scope, labelRe, value) {
  const label = scope.locator('label').filter({ hasText: labelRe }).first();
  await label.waitFor({ state: 'visible', timeout: 15000 });
  const input = label.locator('xpath=following-sibling::*[self::input or self::textarea][1]');
  if (await input.count()) {
    await setReactInput(input.first(), value);
    return;
  }
  await setReactInput(label.locator('xpath=..').locator('input, textarea').first(), value);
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
