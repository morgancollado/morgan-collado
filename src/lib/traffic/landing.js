/**
 * Server-side shaping of a landing before it is stored.
 *
 * Everything the beacon sends is client-controlled, so nothing it says reaches
 * the database until it has been cut down to a short, boring token. That is
 * also what keeps the privacy promise in scripts/traffic-schema.sql: whatever a
 * browser sends, only a pathname, a host, and a handful of tag words survive.
 */

const TOKEN_MAX = 40;
const PATH_MAX = 100;

/**
 * Pages that are never logged. The token-addressed newsletter pages are
 * reached from a reader's own inbox and say nothing about where visitors come
 * from; the queen page is unlisted on purpose.
 */
const EXCLUDED_PATHS = [
  /^\/queen-/,
  /^\/newsletter\/(confirm|manage|unsubscribe)(\/|$)/,
  /^\/api(\/|$)/,
  /^\/_next(\/|$)/,
];

export function sanitizeToken(value) {
  if (value === null || value === undefined) return null;
  const token = String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, TOKEN_MAX);
  return token || null;
}

/**
 * The pathname alone, without query or hash. Case is kept: slugs such as
 * /poetry/Lioness are case-sensitive routes.
 */
export function sanitizePath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  let path = value.split(/[?#]/)[0].replace(/[^A-Za-z0-9/._~%-]/g, "");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  path = path.slice(0, PATH_MAX);
  return path || "/";
}

export function isExcludedPath(path) {
  return EXCLUDED_PATHS.some((pattern) => pattern.test(path));
}

/** A storable landing, or null when the request should not be recorded. */
export function sanitizeLanding(raw) {
  if (!raw || typeof raw !== "object") return null;
  const path = sanitizePath(raw.path);
  if (!path || isExcludedPath(path)) return null;
  return {
    path,
    referrer_host: sanitizeToken(raw.referrer_host),
    tag: sanitizeToken(raw.tag),
    utm_medium: sanitizeToken(raw.utm_medium),
    utm_campaign: sanitizeToken(raw.utm_campaign),
    fbclid: raw.fbclid === true,
  };
}

/**
 * In-app browsers announce themselves in the user agent even when they strip
 * the referrer, which is most of why social traffic looks like "direct".
 * Order matters: Threads' UA can also mention Instagram.
 *
 * These tokens are what the apps send today and they do change, which is why
 * they live in this one list, with a test per entry.
 */
const IN_APP = [
  [/Barcelona/, "threads"],
  [/Instagram/, "instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS/, "facebook"],
  [/LinkedInApp/, "linkedin"],
  [/musical_ly|BytedanceWebview|TikTok/, "tiktok"],
  [/Snapchat/, "snapchat"],
  [/Pinterest/, "pinterest"],
  [/\bLine\//, "line"],
  [/TwitterAndroid/, "x"],
];

export function inAppBrowser(userAgent) {
  const ua = String(userAgent || "");
  for (const [pattern, app] of IN_APP) {
    if (pattern.test(ua)) return app;
  }
  return null;
}

const BOT =
  /bot\b|bot\/|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|embedly|whatsapp\/|telegrambot|discordbot|slackbot|python-requests|curl\/|wget/i;

/** Crawlers and link-preview fetchers. Most never run the beacon; some do. */
export function isBot(userAgent) {
  const ua = String(userAgent || "");
  return !ua || BOT.test(ua);
}
