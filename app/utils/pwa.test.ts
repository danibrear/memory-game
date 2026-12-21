import { describe, expect, it } from "vitest";
import { detectDevice } from "./pwa";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";

const detect = (userAgent: string, platform = "", maxTouchPoints = 0) =>
  detectDevice({ userAgent, platform, maxTouchPoints });

describe("detectDevice", () => {
  it.each([
    ["safari", `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`],
    ["chrome", `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`],
    ["firefox", `${IPHONE} FxiOS/145.0 Mobile/15E148 Safari/605.1.15`],
    ["edge", `${IPHONE} Version/18.0 EdgiOS/143.0 Mobile/15E148 Safari/604.1`],
    ["other", `${IPHONE} Mobile/15E148 Instagram 400.0`],
  ])("spots %s on an iPhone", (iosBrowser, ua) => {
    expect(detect(ua, "iPhone", 5)).toEqual({ platform: "ios", iosBrowser, isTablet: false });
  });

  it("tells an iPad from a Mac", () => {
    const ua = `${MAC} Version/26.0 Safari/605.1.15`;
    expect(detect(ua, "MacIntel", 5)).toMatchObject({ platform: "ios", isTablet: true });
    expect(detect(ua, "MacIntel", 0)).toMatchObject({ platform: "desktop" });
  });

  it("spots Android", () => {
    const ua = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
    expect(detect(ua, "Linux armv81", 5).platform).toBe("android");
  });
});
