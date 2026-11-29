import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import pg from "pg";
import { schemaStatements } from "../scripts/newsletter-statements.mjs";

/**
 * src/lib/traffic/db.js against a real Postgres, with the same driver swap as
 * db.integration.test.js: every SQL string here is the one that ships. Skipped
 * when TEST_DATABASE_URL is absent.
 *
 * In production the traffic log is a separate database from the newsletter.
 * Here it shares the test server, so it gets a Postgres schema of its own —
 * otherwise `landings` would turn up in the newsletter suite's table list.
 */

const URL_ = process.env.TEST_DATABASE_URL;
const SCHEMA = "traffic_test";
const pool = URL_
  ? new pg.Pool({ connectionString: URL_, options: `-c search_path=${SCHEMA}` })
  : null;

function tagged(strings, ...values) {
  const text = strings.reduce(
    (acc, part, i) => acc + part + (i < values.length ? `$${i + 1}` : ""),
    ""
  );
  return pool.query(text, values).then((result) => result.rows);
}

vi.mock("@neondatabase/serverless", () => ({
  neon: () => (...args) => tagged(...args),
}));

if (URL_) process.env.TRAFFIC_DATABASE_URL = URL_;

const { recordLanding, landingsSince } = await import("@/lib/traffic/db");

const here = dirname(fileURLToPath(import.meta.url));

const landing = (over = {}) => ({
  path: "/poetry/ya-casi",
  referrer_host: "l.instagram.com",
  tag: null,
  utm_medium: null,
  utm_campaign: null,
  app: "instagram",
  fbclid: true,
  ...over,
});

describe.skipIf(!URL_)("traffic db against Postgres", () => {
  beforeAll(async () => {
    await pool.query(`create schema if not exists ${SCHEMA}`);
    await pool.query(readFileSync(join(here, "..", "scripts", "traffic-schema.sql"), "utf8"));
  });

  beforeEach(async () => {
    await pool.query("truncate landings");
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("stores a landing dated today and reads it back", async () => {
    expect(await recordLanding(landing())).toBe(true);
    const rows = await landingsSince(30);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject(landing());
    const { rows: [{ today }] } = await pool.query("select (day = current_date) as today from landings");
    expect(today).toBe(true);
  });

  it("stores nulls for absent fields", async () => {
    await recordLanding(landing({ referrer_host: null, app: null, fbclid: false }));
    const [row] = await landingsSince(1);
    expect(row.referrer_host).toBeNull();
    expect(row.app).toBeNull();
    expect(row.fbclid).toBe(false);
  });

  it("stops writing once the day's cap is reached", async () => {
    expect(await recordLanding(landing(), { cap: 2 })).toBe(true);
    expect(await recordLanding(landing(), { cap: 2 })).toBe(true);
    expect(await recordLanding(landing(), { cap: 2 })).toBe(false);
    const { rows: [{ n }] } = await pool.query("select count(*)::int as n from landings");
    expect(n).toBe(2);
  });

  it("only counts today's rows toward the cap", async () => {
    await pool.query("insert into landings (day, path) values (current_date - 1, '/'), (current_date - 1, '/')");
    expect(await recordLanding(landing(), { cap: 2 })).toBe(true);
  });

  it("reads only the requested window, today included", async () => {
    await pool.query(
      "insert into landings (day, path) values (current_date - 40, '/old'), (current_date - 29, '/edge'), (current_date - 30, '/out')"
    );
    await recordLanding(landing({ path: "/today" }));
    const paths = (await landingsSince(30)).map((r) => r.path);
    expect(paths).toEqual(["/edge", "/today"]);
  });

  it("has no column that could identify a reader", async () => {
    const { rows } = await pool.query(
      "select column_name from information_schema.columns where table_name = 'landings' and table_schema = current_schema() order by ordinal_position"
    );
    expect(rows.map((r) => r.column_name)).toEqual([
      "day",
      "path",
      "referrer_host",
      "tag",
      "utm_medium",
      "utm_campaign",
      "app",
      "fbclid",
    ]);
  });

  it("applies one statement at a time, as the HTTP driver sends them, and re-applies cleanly", async () => {
    const statements = schemaStatements("traffic-schema.sql");
    expect(statements).toHaveLength(2);
    for (let pass = 0; pass < 2; pass++) {
      for (const statement of statements) await pool.query(statement);
    }
  });
});
