/**
 * Applies scripts/newsletter-schema.sql to DATABASE_URL.
 *
 *   npm run newsletter:migrate
 */
import { runMigration } from "./migrate-lib.mjs";

await runMigration({ file: "newsletter-schema.sql", envVar: "DATABASE_URL" });
