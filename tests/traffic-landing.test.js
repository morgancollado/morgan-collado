import { describe, it, expect } from "vitest";
import {
  sanitizeLanding,
  sanitizePath,
  sanitizeToken,
  inAppBrowser,
  isBot,
} from "@/lib/traffic/landing";

/**
 * The server's last word on what a landing may contain. The beacon is
 * client-controlled, so these are the rules that keep junk, tokens and
 * personal data out of the log.
 */

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID_WV = "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36";
const UA = {
  safari: `${IPHONE} Version/17.4 Mobile/15E148 Safari/604.1`,
  chrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  instagram: `${IPHONE} Mobile/15E148 Instagram 325.0.0.35.91 (iPhone15,2; iOS 17_4; en_US; en; scale=3.00; 1179x2556; 584946451)`,
  facebook: `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/456.0.0.38.109;FBBV/612345678;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]`,
  linkedin: `${IPHONE} Mobile/15E148 [LinkedInApp]/9.29.6`,
  tiktok: `${ANDROID_WV} musical_ly_2023203030 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/32.3.3 ByteLocale/en BytedanceWebview/d8a21c6`,
  threads: `${IPHONE} Mobile/15E148 Barcelona 289.0.0.77.109 (iPhone15,2; iOS 17_4; en_US; en; scale=3.00; 1179x2556; 497841230)`,
  snapchat: `${IPHONE} Mobile/15E148 Snapchat/12.80.0.40 (like Safari/8617.1.17.10.12, panda)`,
  pinterest: `${IPHONE} Mobile/15E148 [Pinterest/iOS]`,
  line: `${IPHONE} Mobile/15E148 Safari Line/13.17.0`,
  xAndroid: `${ANDROID_WV} TwitterAndroid`,
};

describe("sanitizePath", () => {
  it("keeps the pathname and drops query and hash", () => {
    expect(sanitizePath("/newsletter?token=secret#top")).toBe("/newsletter");
  });

  it("keeps case, because slugs are case-sensitive routes", () => {
    expect(sanitizePath("/poetry/Lioness")).toBe("/poetry/Lioness");
  });

  it("trims a trailing slash but leaves the homepage alone", () => {
    expect(sanitizePath("/blog/")).toBe("/blog");
    expect(sanitizePath("/")).toBe("/");
  });

  it("rejects anything that isn't a site path", () => {
    expect(sanitizePath("https://evil.example/x")).toBeNull();
    expect(sanitizePath(42)).toBeNull();
  });

  it("strips markup characters and caps the length", () => {
    expect(sanitizePath("/<script>x</script>")).toBe("/scriptx/script");
    expect(sanitizePath(`/${"a".repeat(300)}`)).toHaveLength(100);
  });
});

describe("sanitizeToken", () => {
  it("lowercases, drops odd characters and caps at 40", () => {
    expect(sanitizeToken(" LinkedIn ")).toBe("linkedin");
    expect(sanitizeToken("a b|c<d>")).toBe("abcd");
    expect(sanitizeToken("x".repeat(80))).toHaveLength(40);
  });

  it("turns empty and missing into null", () => {
    expect(sanitizeToken("")).toBeNull();
    expect(sanitizeToken("!!!")).toBeNull();
    expect(sanitizeToken(undefined)).toBeNull();
  });
});

describe("sanitizeLanding", () => {
  it("keeps only the known fields", () => {
    expect(
      sanitizeLanding({
        path: "/poetry/ya-casi?ref=x",
        referrer_host: "News.YCombinator.com",
        tag: "LinkedIn",
        utm_medium: "social",
        utm_campaign: "Launch",
        fbclid: true,
        email: "reader@example.com",
        ip: "203.0.113.7",
      })
    ).toEqual({
      path: "/poetry/ya-casi",
      referrer_host: "news.ycombinator.com",
      tag: "linkedin",
      utm_medium: "social",
      utm_campaign: "launch",
      fbclid: true,
    });
  });

  it("treats only a literal true as fbclid", () => {
    expect(sanitizeLanding({ path: "/", fbclid: "yes" }).fbclid).toBe(false);
  });

  it.each([
    "/queen-9k3m7q",
    "/newsletter/confirm",
    "/newsletter/manage",
    "/newsletter/unsubscribe",
    "/api/traffic",
    "/_next/static/chunk.js",
  ])("never records %s", (path) => {
    expect(sanitizeLanding({ path })).toBeNull();
  });

  it("still records the public newsletter page", () => {
    expect(sanitizeLanding({ path: "/newsletter" })).not.toBeNull();
  });

  it("rejects bodies that aren't objects", () => {
    expect(sanitizeLanding(null)).toBeNull();
    expect(sanitizeLanding("hi")).toBeNull();
  });
});

describe("inAppBrowser", () => {
  it.each([
    ["instagram", "instagram"],
    ["facebook", "facebook"],
    ["linkedin", "linkedin"],
    ["tiktok", "tiktok"],
    ["threads", "threads"],
    ["snapchat", "snapchat"],
    ["pinterest", "pinterest"],
    ["line", "line"],
    ["xAndroid", "x"],
  ])("names the %s in-app browser", (key, app) => {
    expect(inAppBrowser(UA[key])).toBe(app);
  });

  it("names nothing for an ordinary browser", () => {
    expect(inAppBrowser(UA.safari)).toBeNull();
    expect(inAppBrowser(UA.chrome)).toBeNull();
    expect(inAppBrowser("")).toBeNull();
  });
});

describe("isBot", () => {
  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "WhatsApp/2.23.20.0",
    "Twitterbot/1.0",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
    "curl/8.5.0",
    "",
  ])("flags %j", (ua) => {
    expect(isBot(ua)).toBe(true);
  });

  it.each(Object.entries(UA))("lets %s through", (_, ua) => {
    expect(isBot(ua)).toBe(false);
  });
});

