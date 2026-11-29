import { describe, it, expect } from "vitest";
import { classify, lookup } from "@/lib/traffic/classify";

const siteHost = "morgancollado.com";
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
const c = (over) => classify(row(over), { siteHost });

describe("classify precedence", () => {
  it("credits the real referrer over a tag on a re-shared link", () => {
    // A ?ref=linkedin link re-posted on Hacker News is Hacker News traffic.
    expect(c({ referrer_host: "news.ycombinator.com", tag: "linkedin" })).toEqual({
      source: "hackernews",
      medium: "referral",
      signal: "referrer",
    });
  });

  it("keeps an email tag when the referrer is Gmail's google.com redirect", () => {
    expect(c({ referrer_host: "www.google.com", tag: "newsletter", utm_medium: "email" })).toEqual({
      source: "newsletter",
      medium: "email",
      signal: "tag",
    });
  });

  it("keeps an email tag when the referrer is a webmail host", () => {
    expect(c({ referrer_host: "mail.google.com", tag: "newsletter" }).source).toBe("newsletter");
  });

  it("does not let a social tag override a search referrer", () => {
    // Google can index /?ref=linkedin; a searcher who finds it came from Google.
    expect(c({ referrer_host: "www.google.com", tag: "linkedin" })).toMatchObject({
      source: "google",
      signal: "referrer",
    });
  });

  it("uses the tag when there is no referrer", () => {
    expect(c({ tag: "resume" })).toEqual({ source: "resume", medium: "document", signal: "tag" });
  });

  it("prefers utm_medium when the link set one", () => {
    expect(c({ tag: "linkedin", utm_medium: "post" }).medium).toBe("post");
  });

  it("keeps unknown tags as they are", () => {
    expect(c({ tag: "conference-badge" })).toEqual({
      source: "conference-badge",
      medium: "tagged",
      signal: "tag",
    });
  });

  it("falls back to the in-app browser, then fbclid", () => {
    expect(c({ app: "instagram", fbclid: true })).toEqual({
      source: "instagram",
      medium: "social",
      signal: "in-app",
    });
    expect(c({ fbclid: true })).toEqual({ source: "meta", medium: "social", signal: "click-id" });
  });

  it("calls the rest direct, with nothing to go on", () => {
    expect(c({ path: "/poetry/ya-casi" })).toEqual({ source: "direct", medium: "none", signal: "none" });
  });

  it("ignores the site's own host, with or without www", () => {
    expect(c({ referrer_host: "www.morgancollado.com" }).signal).toBe("none");
    expect(c({ referrer_host: "morgancollado.com", tag: "resume" }).signal).toBe("tag");
  });
});

describe("lookup", () => {
  it.each([
    ["chatgpt.com", "chatgpt", "ai"],
    ["chat.openai.com", "chatgpt", "ai"],
    ["www.perplexity.ai", "perplexity", "ai"],
    ["gemini.google.com", "gemini", "ai"],
    ["copilot.microsoft.com", "copilot", "ai"],
    ["claude.ai", "claude", "ai"],
    ["com.google.android.gm", "gmail", "email"],
    ["nam12.safelinks.protection.outlook.com", "outlook", "email"],
    ["www.google.co.uk", "google", "search"],
    ["duckduckgo.com", "duckduckgo", "search"],
    ["l.instagram.com", "instagram", "social"],
    ["lm.facebook.com", "facebook", "social"],
    ["t.co", "x", "social"],
    ["lnkd.in", "linkedin", "social"],
    ["com.linkedin.android", "linkedin", "social"],
    ["news.ycombinator.com", "hackernews", "referral"],
    ["old.reddit.com", "reddit", "referral"],
    ["twitter", "x", "social"],
  ])("%s → %s/%s", (value, source, medium) => {
    expect(lookup(value)).toEqual({ source, medium });
  });

  it("does not mistake a lookalike domain for a known one", () => {
    expect(lookup("notlinkedin.com")).toBeNull();
    expect(lookup("t.co.evil.example")).toBeNull();
  });

  it("labels an unknown referrer host as a referral by its bare host", () => {
    expect(c({ referrer_host: "www.someblog.example" })).toEqual({
      source: "someblog.example",
      medium: "referral",
      signal: "referrer",
    });
  });
});
