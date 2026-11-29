/**
 * Turns a stored landing into a source, a medium, and how we know.
 *
 * This runs when the report runs, not when a visit is recorded, so a fix here
 * re-labels the whole history.
 *
 * `signal` says how confident the attribution is:
 *   referrer — the browser said where it came from
 *   tag      — a ?ref= or utm_source on a link we control
 *   in-app   — the in-app browser named itself in its user agent
 *   click-id — Meta's fbclid was on the URL
 *   none     — nothing to go on; an untagged link pasted into a message,
 *              a bookmark, a typed address
 */

/**
 * Host rules, first match wins, so the specific Google properties come before
 * Google search. Each entry matches the domain itself or any subdomain of it.
 */
const HOSTS = [
  // AI assistants
  ["chatgpt.com", "chatgpt", "ai"],
  ["chat.openai.com", "chatgpt", "ai"],
  ["perplexity.ai", "perplexity", "ai"],
  ["gemini.google.com", "gemini", "ai"],
  ["copilot.microsoft.com", "copilot", "ai"],
  ["claude.ai", "claude", "ai"],
  // Webmail and mail apps
  ["mail.google.com", "gmail", "email"],
  ["com.google.android.gm", "gmail", "email"],
  ["outlook.live.com", "outlook", "email"],
  ["outlook.office.com", "outlook", "email"],
  ["safelinks.protection.outlook.com", "outlook", "email"],
  ["mail.yahoo.com", "yahoo-mail", "email"],
  // Search
  ["com.google.android.googlequicksearchbox", "google", "search"],
  ["bing.com", "bing", "search"],
  ["duckduckgo.com", "duckduckgo", "search"],
  ["search.yahoo.com", "yahoo", "search"],
  ["ecosia.org", "ecosia", "search"],
  ["search.brave.com", "brave", "search"],
  // Social
  ["linkedin.com", "linkedin", "social"],
  ["lnkd.in", "linkedin", "social"],
  ["com.linkedin.android", "linkedin", "social"],
  ["t.co", "x", "social"],
  ["x.com", "x", "social"],
  ["twitter.com", "x", "social"],
  ["instagram.com", "instagram", "social"],
  ["facebook.com", "facebook", "social"],
  ["threads.net", "threads", "social"],
  ["bsky.app", "bluesky", "social"],
  ["tiktok.com", "tiktok", "social"],
  ["org.telegram.messenger", "telegram", "social"],
  ["com.slack", "slack", "social"],
  ["app.slack.com", "slack", "social"],
  ["discord.com", "discord", "social"],
  ["com.reddit.frontpage", "reddit", "social"],
  // Communities and references
  ["news.ycombinator.com", "hackernews", "referral"],
  ["reddit.com", "reddit", "referral"],
  ["github.com", "github", "referral"],
];

/** Google search on any country domain. Checked after the specific rules. */
const GOOGLE_SEARCH = /(^|\.)google\.[a-z.]+$/;

/** Bare words that may appear in ?ref= or utm_source. */
const NAMES = {
  newsletter: "email",
  email: "email",
  resume: "document",
  cv: "document",
  linkedin: "social",
  instagram: "social",
  facebook: "social",
  threads: "social",
  tiktok: "social",
  bluesky: "social",
  x: "social",
  twitter: "social",
  github: "referral",
  hackernews: "referral",
  reddit: "referral",
  chatgpt: "ai",
  perplexity: "ai",
};

function stripWww(host) {
  return host.replace(/^www\./, "");
}

function matchesDomain(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

/** { source, medium } for a host or tag word, or null when it is unknown. */
export function lookup(value) {
  if (!value) return null;
  const host = stripWww(value);
  for (const [domain, source, medium] of HOSTS) {
    if (matchesDomain(host, domain)) return { source, medium };
  }
  if (GOOGLE_SEARCH.test(host)) return { source: "google", medium: "search" };
  const name = host === "twitter" ? "x" : host;
  if (NAMES[name]) return { source: name, medium: NAMES[name] };
  return null;
}

function fromReferrer(host) {
  return lookup(host) || { source: stripWww(host), medium: "referral" };
}

function fromTag(tag, utmMedium) {
  const known = lookup(tag);
  return {
    source: known ? known.source : tag,
    medium: utmMedium || (known ? known.medium : "tagged"),
  };
}

export function classify(row, { siteHost } = {}) {
  const site = siteHost ? stripWww(siteHost) : null;
  const host = row.referrer_host ? stripWww(row.referrer_host) : null;
  const external = host && host !== site ? host : null;

  if (external && row.tag) {
    const referred = fromReferrer(external);
    const tagged = fromTag(row.tag, row.utm_medium);
    // A real referrer beats a tag: a ?ref=linkedin link someone re-posts on
    // Hacker News is Hacker News traffic. The one exception is an email link
    // arriving via search or webmail — Gmail on the web sends every click
    // through google.com/url, so the referrer there is the mail client's
    // plumbing, not a place anyone found the link.
    const plumbing = referred.medium === "search" || referred.medium === "email";
    if (tagged.medium === "email" && plumbing) return { ...tagged, signal: "tag" };
    return { ...referred, signal: "referrer" };
  }
  if (external) return { ...fromReferrer(external), signal: "referrer" };
  if (row.tag) return { ...fromTag(row.tag, row.utm_medium), signal: "tag" };
  // The app is checked before fbclid: an Instagram in-app visit carries both,
  // and "instagram" says more than "somewhere in Meta".
  if (row.app) return { source: row.app, medium: "social", signal: "in-app" };
  if (row.fbclid) return { source: "meta", medium: "social", signal: "click-id" };
  return { source: "direct", medium: "none", signal: "none" };
}
