"use client";

import { useEffect } from "react";
import { shouldRecord, collectLanding, notrackChange } from "@/lib/traffic/beacon-logic";

const LANDED = "traffic:landed";
const IGNORE = "traffic:ignore";

function read(storage, key) {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, value);
  } catch {
    // Private modes and blocked storage: the landing rule still holds without it.
  }
}

/**
 * Reports where this tab came from, once, to /api/traffic.
 *
 * No cookie and nothing that follows the reader: a per-tab flag so the same
 * tab isn't counted twice, and a per-device opt-out (`?notrack=1`) for the
 * site's owner. The address bar is left exactly as it is.
 */
export default function TrafficBeacon() {
  useEffect(() => {
    try {
      const change = notrackChange(window.location.search);
      if (change) write("localStorage", IGNORE, change === "set" ? "1" : null);

      const record = shouldRecord({
        referrer: document.referrer,
        origin: window.location.origin,
        gpc: navigator.globalPrivacyControl === true,
        ignored: read("localStorage", IGNORE) === "1",
        landed: read("sessionStorage", LANDED) === "1",
      });
      if (!record || typeof navigator.sendBeacon !== "function") return;

      // A plain string body: a JSON Blob is not a CORS-safelisted type, and
      // some browsers have refused to beacon one.
      navigator.sendBeacon(
        "/api/traffic",
        JSON.stringify(collectLanding(window.location.href, document.referrer))
      );
      write("sessionStorage", LANDED, "1");
    } catch {
      // Analytics never gets to break a page.
    }
  }, []);

  return null;
}
