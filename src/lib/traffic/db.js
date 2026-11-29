import { neon } from "@neondatabase/serverless";

/**
 * The traffic log's queries. Its own connection, to its own Neon project:
 * every landing wakes this database, and on the free plan a project that runs
 * out of compute hours is suspended for the rest of the billing period. Sharing
 * the newsletter's database would put signups and one-click unsubscribe on
 * the same meter.
 */

let client;

function db() {
  if (!client) {
    const url = process.env.TRAFFIC_DATABASE_URL;
    if (!url) throw new Error("TRAFFIC_DATABASE_URL is not set.");
    // Lazy for the same reason as the newsletter's client: the module is
    // imported during `next build`, where no query ever runs.
    client = neon(url);
  }
  return client;
}

/**
 * The most landings stored on one day. The endpoint is public and anyone with
 * curl can post to it, so this is what bounds storage when someone does —
 * not the per-instance rate limiter, which resets per isolate. Concurrent
 * requests can overshoot it by a few rows, which is fine.
 */
export const DAILY_CAP = 5000;

/** Store one landing. Resolves true if it was written, false if capped. */
export async function recordLanding(landing, { cap = DAILY_CAP } = {}) {
  const sql = db();
  const rows = await sql`
    insert into landings (path, referrer_host, tag, utm_medium, utm_campaign, app, fbclid)
    select ${landing.path}::text, ${landing.referrer_host}::text, ${landing.tag}::text,
           ${landing.utm_medium}::text, ${landing.utm_campaign}::text, ${landing.app}::text,
           ${landing.fbclid}::boolean
    where (select count(*) from landings where day = current_date) < ${cap}::int
    returning 1 as written
  `;
  return rows.length > 0;
}

/** Every landing in the last `days` days, today included. */
export async function landingsSince(days) {
  const sql = db();
  return sql`
    select day, path, referrer_host, tag, utm_medium, utm_campaign, app, fbclid
    from landings
    where day > current_date - ${days}::int
    order by day
  `;
}
