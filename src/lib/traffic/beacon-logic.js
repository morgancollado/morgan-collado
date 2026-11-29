/**
 * The decisions the browser makes before sending a landing, kept as plain
 * functions so they can be tested without a DOM.
 */

/**
 * Whether this page load is a landing worth reporting.
 *
 * A load whose referrer is this site is never a landing, whatever storage
 * says. Without that rule, a reader cmd-clicking three poems from /poetry
 * opens three tabs with empty sessionStorage and the report gains three
 * "deep links shared privately" that were nothing of the sort.
 */
export function shouldRecord({ referrer, origin, gpc, ignored, landed }) {
  if (gpc || ignored || landed) return false;
  if (referrer && sameOrigin(referrer, origin)) return false;
  return true;
}

function sameOrigin(referrer, origin) {
  try {
    return new URL(referrer).origin === origin;
  } catch {
    return false;
  }
}

/**
 * The host a referrer names, and nothing more of it. Android apps that open
 * links in a Custom Tab send `android-app://<package>/`, which is often the
 * only clue a Gmail or LinkedIn app visit leaves.
 */
export function referrerHost(referrer) {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol === "android-app:") return url.host || null;
    if (url.protocol === "http:" || url.protocol === "https:") return url.hostname;
    return null;
  } catch {
    return null;
  }
}

/** What the beacon sends. The server sanitises all of it again. */
export function collectLanding(href, referrer) {
  const url = new URL(href);
  const params = url.searchParams;
  return {
    path: url.pathname,
    referrer_host: referrerHost(referrer),
    tag: params.get("utm_source") || params.get("ref") || null,
    utm_medium: params.get("utm_medium") || null,
    utm_campaign: params.get("utm_campaign") || null,
    fbclid: params.has("fbclid"),
  };
}

/**
 * `?notrack=1` opts this device out of the log (for the site's owner, so their
 * own visits don't count) and `?notrack=0` opts back in.
 */
export function notrackChange(search) {
  const value = new URLSearchParams(search).get("notrack");
  if (value === "1") return "set";
  if (value === "0") return "clear";
  return null;
}
