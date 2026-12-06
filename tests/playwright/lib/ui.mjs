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

/** Encode a plain object as the Zite serverFn `data` wire payload. */
export function encodeServerFnData(obj) {
  const keys = Object.keys(obj);
  const values = keys.map((k) => {
    const v = obj[k];
    if (v == null) return { t: 2, s: 0 };
    if (typeof v === 'string') return { t: 1, s: v };
    if (typeof v === 'boolean') return { t: 2, s: v ? 2 : 1 };
    if (typeof v === 'number') return { t: 3, n: v };
    return { t: 1, s: String(v) };
  });
  return {
    t: {
      t: 10,
      i: 0,
      p: { k: ['data'], v: [{ t: 10, i: 1, p: { k: keys, v: values } }] },
    },
  };
}

/** Call a signed-in Zite serverFn from the page context (same-origin cookies). */
export async function callServerFn(page, name, data) {
  const payload = encodeServerFnData(data);
  return page.evaluate(
    async ({ fn, body }) => {
      const res = await fetch(`/_serverFn/${fn}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      return { ok: res.ok, status: res.status, text: await res.text() };
    },
    { fn: name, body: payload },
  );
}
