/** Standard smoke viewports for phone / tablet / desktop. */

export const VIEWPORTS = [
  {
    id: 'phone_390',
    width: 390,
    height: 844,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'tablet_820',
    width: 820,
    height: 1180,
    isMobile: false,
    hasTouch: true,
  },
  {
    id: 'desktop_1440',
    width: 1440,
    height: 900,
    isMobile: false,
    hasTouch: false,
  },
];

export function contextOptionsFor(vp, storageState) {
  const opts = {
    viewport: { width: vp.width, height: vp.height },
    storageState,
  };
  if (vp.isMobile) {
    opts.isMobile = true;
    opts.hasTouch = true;
  } else if (vp.hasTouch) {
    opts.hasTouch = true;
  }
  if (vp.userAgent) opts.userAgent = vp.userAgent;
  return opts;
}
