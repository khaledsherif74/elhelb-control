import { test, expect } from "vitest";
import { lookOf } from "./statusLook";

test("open is green until it has been open a minute, then red", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const open = (secs) => ({ status: "open", openSince: new Date(now - secs * 1000).toISOString() });
  expect(lookOf(open(59), now).tone).toBe("open");
  expect(lookOf(open(60), now).tone).toBe("long");
  expect(lookOf({ status: "open" }, now).tone).toBe("open");
  expect(lookOf({ status: "closed", openSince: open(600).openSince }, now).tone).toBe("closed");
});
