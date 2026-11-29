/**
 * Applies one schema file to the database named by one environment variable.
 *
 * Shared by the newsletter and traffic migrations, which deliberately live in
 * separate Neon projects: analytics writes wake their database on every visit,
 * and on the free plan a project that runs out of compute hours is suspended
 * until the next billing period. Keeping them apart means a busy month for the
 * traffic log can never take signups or unsubscribe links down with it.
 *
 * Standalone by design, like scripts/generate-og-images.mjs — wiring a
 * migration framework into `build` would be the heaviest thing in the repo.
 * Every statement is `if not exists`, so re-running is a no-op.
 */
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";
import { schemaStatements } from "./newsletter-statements.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export async function runMigration({ file, envVar }) {
  dotenv.config({ path: join(here, "..", ".env.local") });

  const url = process.env[envVar];
  if (!url) {
    console.error(`${envVar} is not set. Add it to .env.local (see .env.local.example).`);
    process.exit(1);
  }

  const statements = schemaStatements(file);
  const sql = neon(url);

  for (const statement of statements) {
    const label = statement.replace(/\s+/g, " ").slice(0, 60);
    try {
      // Called as a plain function: driver 0.10 has no sql.query().
      await sql(statement);
      console.log(`ok   ${label}…`);
    } catch (error) {
      console.error(`fail ${label}…`);
      console.error(error.message);
      process.exit(1);
    }
  }

  console.log(`\nApplied ${statements.length} statements from ${file}.`);
}
