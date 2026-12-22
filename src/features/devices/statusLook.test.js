import { test, expect, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { createElement } from "react";
import { lookOf, openMinutes, useLook } from "./statusLook";

test("open is green until it has been open a minute, then red", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const open = (secs) => ({ status: "open", openSince: new Date(now - secs * 1000).toISOString() });
  expect(lookOf(open(59), now).tone).toBe("open");
  expect(lookOf(open(60), now).tone).toBe("long");
  expect(lookOf({ status: "open" }, now).tone).toBe("open");
  expect(lookOf({ status: "closed", openSince: open(600).openSince }, now).tone).toBe("closed");
});

test("the open minutes go up by themselves while the page stays open", () => {
  vi.useFakeTimers({ now: Date.parse("2026-12-20T12:00:00Z") });
  try {
    const device = { status: "open", openSince: "2026-12-20T11:47:30Z" };
    const Minutes = () => {
      useLook(device);
      return createElement("p", null, openMinutes(device));
    };
    render(createElement(Minutes));
    expect(screen.getByText("12")).toBeTruthy();
    act(() => vi.advanceTimersByTime(31_000));
    expect(screen.getByText("13")).toBeTruthy();
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText("14")).toBeTruthy();
    expect(openMinutes({ ...device, status: "closed" })).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
