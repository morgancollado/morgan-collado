/**
 * Prints the traffic report as markdown. Runs on your machine against
 * TRAFFIC_DATABASE_URL from .env.local, and nowhere else: this repository is
 * public, so a GitHub Actions job summary would publish the numbers.
 *
 *   npm run traffic:report
 *   TRAFFIC_DAYS=7 npm run traffic:report
 *
 * vite-node runs it so the `@/` imports resolve as they do in the app.
 */
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { landingsSince } from "@/lib/traffic/db";
import { renderReport } from "@/lib/traffic/report";
import { siteOrigin } from "@/lib/site";

const here = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(here, "..", ".env.local") });

if (!process.env.TRAFFIC_DATABASE_URL) {
  console.error(
    "TRAFFIC_DATABASE_URL is not set. Add it to .env.local (see .env.local.example)."
  );
  process.exit(1);
}

const days = Number.parseInt(process.env.TRAFFIC_DAYS || "30", 10);
if (!Number.isInteger(days) || days < 1) {
  console.error("TRAFFIC_DAYS must be a whole number of days, 1 or more.");
  process.exit(1);
}

// The production host, so the site's own referrers don't count as a source.
const siteHost = new URL(process.env.TRAFFIC_SITE_URL || siteOrigin).hostname;

const rows = await landingsSince(days);
console.log(renderReport(rows, { days, siteHost }));
