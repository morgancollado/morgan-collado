import { sanitizeLanding, inAppBrowser, isBot } from "@/lib/traffic/landing";
import { recordLanding } from "@/lib/traffic/db";

export const runtime = "edge";

/** Requests bigger than any real landing are not parsed at all. */
const MAX_BODY = 2048;

function noContent() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

/**
 * Records one landing from src/components/traffic-beacon.js.
 *
 * Always answers 204, including when it writes nothing: the beacon ignores
 * the response, and a public endpoint that explained its refusals would only
 * be helping someone tune junk to get past them.
 */
export async function POST(req) {
  // Previews and local dev never write, so test clicks don't pollute the log.
  if (process.env.VERCEL_ENV !== "production") return noContent();

  // Browsers send this on every fetch. Absent means a script; anything other
  // than same-origin means another site is posting here.
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return noContent();

  const userAgent = req.headers.get("user-agent") || "";
  if (isBot(userAgent)) return noContent();

  let raw;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return noContent();
    raw = JSON.parse(text);
  } catch {
    return noContent();
  }

  const landing = sanitizeLanding(raw);
  if (!landing) return noContent();

  // Awaited, not fire-and-forget: an edge isolate can be frozen as soon as the
  // response is sent, taking an unfinished write with it.
  try {
    await recordLanding({ ...landing, app: inAppBrowser(userAgent) });
  } catch (error) {
    console.error("traffic: write failed:", error);
  }
  return noContent();
}
