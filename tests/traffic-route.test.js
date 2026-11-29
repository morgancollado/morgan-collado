import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

/**
 * The public endpoint. The database is replaced with a recorder so these
 * check exactly what would be written, and when nothing should be.
 */

const recordLanding = vi.fn();
vi.mock("@/lib/traffic/db", () => ({ recordLanding: (...args) => recordLanding(...args) }));

const { POST } = await import("@/app/api/traffic/route");

const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const INSTAGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 325.0.0.35.91 (iPhone15,2; iOS 17_4; en_US; en; scale=3.00; 1179x2556; 584946451)";

function beacon(body, headers = {}) {
  return new Request("https://morgancollado.com/api/traffic", {
    method: "POST",
    headers: { "user-agent": SAFARI, "sec-fetch-site": "same-origin", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "production");
  recordLanding.mockReset();
  recordLanding.mockResolvedValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/traffic", () => {
  it("records a sanitised landing and answers 204", async () => {
    const res = await POST(beacon({ path: "/poetry/ya-casi?x=1", referrer_host: null, tag: "LinkedIn" }));
    expect(res.status).toBe(204);
    expect(recordLanding).toHaveBeenCalledWith({
      path: "/poetry/ya-casi",
      referrer_host: null,
      tag: "linkedin",
      utm_medium: null,
      utm_campaign: null,
      fbclid: false,
      app: null,
    });
  });

  it("names the in-app browser from the request's own user agent", async () => {
    await POST(beacon({ path: "/" }, { "user-agent": INSTAGRAM }));
    expect(recordLanding.mock.calls[0][0].app).toBe("instagram");
  });

  it("ignores an app the client claims in the body", async () => {
    await POST(beacon({ path: "/", app: "tiktok" }));
    expect(recordLanding.mock.calls[0][0].app).toBeNull();
  });

  it("writes nothing outside production", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const res = await POST(beacon({ path: "/" }));
    expect(res.status).toBe(204);
    expect(recordLanding).not.toHaveBeenCalled();
  });

  it.each(["cross-site", "same-site", "none"])("writes nothing for Sec-Fetch-Site: %s", async (value) => {
    await POST(beacon({ path: "/" }, { "sec-fetch-site": value }));
    expect(recordLanding).not.toHaveBeenCalled();
  });

  it("writes nothing for bots", async () => {
    await POST(beacon({ path: "/" }, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }));
    expect(recordLanding).not.toHaveBeenCalled();
  });

  it.each([
    ["malformed JSON", "{nope"],
    ["an oversized body", JSON.stringify({ path: "/", tag: "x".repeat(5000) })],
    ["an excluded path", { path: "/newsletter/manage" }],
  ])("writes nothing for %s", async (_, body) => {
    const res = await POST(beacon(body));
    expect(res.status).toBe(204);
    expect(recordLanding).not.toHaveBeenCalled();
  });

  it("waits for the write before answering", async () => {
    let finished = false;
    recordLanding.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => ((finished = true), resolve(true)), 10))
    );
    await POST(beacon({ path: "/" }));
    expect(finished).toBe(true);
  });

  it("still answers 204 when the database fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    recordLanding.mockRejectedValue(new Error("compute suspended"));
    const res = await POST(beacon({ path: "/" }));
    expect(res.status).toBe(204);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
