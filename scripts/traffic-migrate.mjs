/**
 * Applies scripts/traffic-schema.sql to TRAFFIC_DATABASE_URL — a Neon project
 * of its own, never the newsletter's (see migrate-lib.mjs for why).
 *
 *   npm run traffic:migrate
 */
import { runMigration } from "./migrate-lib.mjs";

await runMigration({ file: "traffic-schema.sql", envVar: "TRAFFIC_DATABASE_URL" });
