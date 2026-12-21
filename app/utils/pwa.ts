/**
 * Works out which "add to home screen" steps a visitor needs.
 * Adapted from FanScout's src/utils/pwa.ts.
 */

export type DevicePlatform = "ios" | "android" | "desktop";

/**
 * Every iPhone browser can add to the home screen, but each one keeps the
 * control somewhere different, so the steps have to differ too.
 */
export type IosBrowser = "safari" | "chrome" | "firefox" | "edge" | "other";

/** The `beforeinstallprompt` event, which TypeScript's DOM lib does not model. */
export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export interface Device {
  platform: DevicePlatform;
  /** Only meaningful on iOS. */
  iosBrowser: IosBrowser;
  /** iPads keep their browser buttons at the top instead of the bottom. */
  isTablet: boolean;
}

function getIosBrowser(ua: string): IosBrowser {
  if (/CriOS/.test(ua)) return "chrome";
  if (/FxiOS/.test(ua)) return "firefox";
  if (/EdgiOS/.test(ua)) return "edge";
  // Every iOS browser claims Safari, so only trust it once the others are out.
  // Apps like Instagram open links in a browser that leaves "Safari" off.
  if (/Safari/.test(ua)) return "safari";
  return "other";
}

export function detectDevice(
  nav: Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints">,
): Device {
  const ua = nav.userAgent;
  // iPads pretend to be Macs, but no Mac has a touch screen.
  const isIpad =
    /iPad/.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  if (isIpad || /iPhone|iPod/.test(ua)) {
    return { platform: "ios", iosBrowser: getIosBrowser(ua), isTablet: isIpad };
  }
  return {
    platform: /Android/i.test(ua) ? "android" : "desktop",
    iosBrowser: "other",
    isTablet: false,
  };
}

/** True when opened from a home screen icon instead of a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // Older iPhones don't report a display mode.
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
