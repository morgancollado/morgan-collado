import { describe, it, expect } from "vitest";
import {
  shouldRecord,
  referrerHost,
  collectLanding,
  notrackChange,
} from "@/lib/traffic/beacon-logic";

const origin = "https://morgancollado.com";
const fresh = { referrer: "", origin, gpc: false, ignored: false, landed: false };

describe("shouldRecord", () => {
  it("records a first load with no referrer", () => {
    expect(shouldRecord(fresh)).toBe(true);
  });

  it("records a first load from another site", () => {
    expect(shouldRecord({ ...fresh, referrer: "https://news.ycombinator.com/" })).toBe(true);
  });

  it("never records a load referred by this site, even in a fresh tab", () => {
    // Cmd-clicking a poem from /poetry opens a tab with empty sessionStorage.
    // It is not a landing, and counting it would inflate "shared privately".
    expect(shouldRecord({ ...fresh, referrer: `${origin}/poetry` })).toBe(false);
  });

  it("treats www and other subdomains as other origins", () => {
    expect(shouldRecord({ ...fresh, referrer: "https://www.morgancollado.com/" })).toBe(true);
  });

  it.each(["gpc", "ignored", "landed"])("skips when %s is set", (flag) => {
    expect(shouldRecord({ ...fresh, [flag]: true })).toBe(false);
  });

  it("does not throw on a malformed referrer", () => {
    expect(shouldRecord({ ...fresh, referrer: "not a url" })).toBe(true);
  });
});

describe("referrerHost", () => {
  it("keeps only the host of a web referrer", () => {
    expect(referrerHost("https://www.google.com/search?q=private+words")).toBe("www.google.com");
  });

  it("keeps the package of an Android app referrer", () => {
    expect(referrerHost("android-app://com.google.android.gm/")).toBe("com.google.android.gm");
    expect(referrerHost("android-app://com.linkedin.android")).toBe("com.linkedin.android");
  });

  it("ignores empty, odd and unparseable referrers", () => {
    expect(referrerHost("")).toBeNull();
    expect(referrerHost("file:///Users/me/resume.pdf")).toBeNull();
    expect(referrerHost("nope")).toBeNull();
  });
});

describe("collectLanding", () => {
  it("collects path, tags and fbclid without the rest of the URL", () => {
    expect(
      collectLanding(
        "https://morgancollado.com/poetry/ya-casi?utm_source=newsletter&utm_medium=email&utm_campaign=poetry-ya-casi&fbclid=IwAR1&token=secret",
        "https://l.instagram.com/"
      )
    ).toEqual({
      path: "/poetry/ya-casi",
      referrer_host: "l.instagram.com",
      tag: "newsletter",
      utm_medium: "email",
      utm_campaign: "poetry-ya-casi",
      fbclid: true,
    });
  });

  it("reads ?ref= when there is no utm_source", () => {
    expect(collectLanding("https://morgancollado.com/?ref=linkedin", "").tag).toBe("linkedin");
  });

  it("sends nulls, not empty strings, for what's absent", () => {
    expect(collectLanding("https://morgancollado.com/", "")).toEqual({
      path: "/",
      referrer_host: null,
      tag: null,
      utm_medium: null,
      utm_campaign: null,
      fbclid: false,
    });
  });
});

describe("notrackChange", () => {
  it("opts out with 1, back in with 0, and otherwise leaves it alone", () => {
    expect(notrackChange("?notrack=1")).toBe("set");
    expect(notrackChange("?notrack=0")).toBe("clear");
    expect(notrackChange("?ref=x")).toBeNull();
    expect(notrackChange("")).toBeNull();
  });
});
