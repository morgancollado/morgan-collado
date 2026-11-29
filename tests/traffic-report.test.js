import { describe, it, expect } from "vitest";
import { renderReport } from "@/lib/traffic/report";

const row = (over = {}) => ({
  path: "/",
  referrer_host: null,
  tag: null,
  utm_medium: null,
  utm_campaign: null,
  app: null,
  fbclid: false,
  ...over,
});

const opts = { days: 30, siteHost: "morgancollado.com" };

describe("renderReport", () => {
  it("says so when there is nothing yet", () => {
    expect(renderReport([], opts)).toContain("No landings recorded.");
  });

  it("opens with how much of the traffic it can explain", () => {
    const report = renderReport(
      [
        row({ referrer_host: "news.ycombinator.com" }),
        row({ tag: "linkedin" }),
        row({ app: "instagram" }),
        row({ path: "/poetry/ya-casi" }),
      ],
      opts
    );
    expect(report).toContain("**4** landings.");
    expect(report).toContain("| Referrer | 1 | 25% |");
    expect(report).toContain("| Tagged link | 1 | 25% |");
    expect(report).toContain("| In-app browser | 1 | 25% |");
    expect(report).toContain("| Meta click id | 0 | 0% |");
    expect(report).toContain("| Unknown | 1 | 25% |");
    expect(report.indexOf("How much we can explain")).toBeLessThan(report.indexOf("### Sources"));
  });

  it("splits unknown landings into homepage and deep links", () => {
    const report = renderReport(
      [row(), row(), row({ path: "/poetry/ya-casi" }), row({ path: "/poetry/ya-casi" }), row({ path: "/blog/onboarding" })],
      opts
    );
    expect(report).toContain("Homepage (typed, bookmarked, resume): **2**");
    expect(report).toContain("Deep links (almost always shared): **3**");
    expect(report).toContain("| /poetry/ya-casi | 2 |");
    expect(report).toContain("| /blog/onboarding | 1 |");
  });

  it("lists sources with medium and signal, most first", () => {
    const report = renderReport(
      [row({ tag: "linkedin" }), row({ tag: "linkedin" }), row({ referrer_host: "t.co" })],
      opts
    );
    const linkedin = report.indexOf("| linkedin | social | tag | 2 | 67% |");
    const x = report.indexOf("| x | social | referrer | 1 | 33% |");
    expect(linkedin).toBeGreaterThan(-1);
    expect(x).toBeGreaterThan(linkedin);
  });

  it("breaks newsletter landings down by send", () => {
    const report = renderReport(
      [
        row({ tag: "newsletter", utm_medium: "email", utm_campaign: "poetry-ya-casi", path: "/poetry/ya-casi" }),
        row({ tag: "newsletter", utm_medium: "email", utm_campaign: "poetry-ya-casi", path: "/poetry/ya-casi" }),
        row({ tag: "newsletter", utm_medium: "email", utm_campaign: "blog-onboarding", path: "/blog/onboarding" }),
      ],
      opts
    );
    expect(report).toContain("### Newsletter");
    expect(report).toContain("| poetry-ya-casi | 2 |");
    expect(report).toContain("| blog-onboarding | 1 |");
  });

  it("shows top pages for each leading source", () => {
    const report = renderReport(
      [row({ tag: "linkedin", path: "/about" }), row({ tag: "linkedin", path: "/about" }), row({ tag: "linkedin", path: "/blog" })],
      opts
    );
    expect(report).toContain("**linkedin**: /about (2), /blog (1)");
  });
});
