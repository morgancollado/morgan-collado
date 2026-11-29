-- Traffic log schema. Applied by `npm run traffic:migrate` to
-- TRAFFIC_DATABASE_URL, which is a separate Neon project from the newsletter.
-- Idempotent and safe to re-run. No semicolons in comments: the migration
-- splits statements on them.

-- One row per landing: the first page load in a tab that arrived from
-- somewhere other than this site.
--
-- What is kept is what it takes to say where a visit came from, and nothing
-- that says who it was. No IP, no full user agent, no full referrer URL (those
-- carry search terms), no query string (some pages carry tokens), no
-- timestamp finer than the day, and no serial id — insertion order would be
-- the one thing a row could add beyond an aggregate count.
--
-- Rows hold the sanitised raw inputs rather than a classified source, so a
-- fix to the classifier in src/lib/traffic/classify.js applies to the whole
-- history the next time the report runs.
create table if not exists landings (
  day           date    not null default current_date,
  path          text    not null,               -- pathname only, ≤100 chars
  referrer_host text,                           -- host only, android-app:// → package name
  tag           text,                           -- ?ref= or utm_source
  utm_medium    text,
  utm_campaign  text,
  app           text,                           -- in-app browser, from the UA, server-side
  fbclid        boolean not null default false  -- Meta's click id was present
);

create index if not exists landings_day_idx on landings (day);
