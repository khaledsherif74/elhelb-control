import { useEffect, useState } from "react";

export const STATUS = {
  closed: { label: "Closed", tone: "closed" },
  open: { label: "Open", tone: "open", openIcon: true },
  unlocked: { label: "Unlocked, still closed", tone: "unlocked" },
  offline: { label: "Offline", tone: "offline" },
  unknown: { label: "Checking…", tone: "offline" },
};

export const DOOR_UNKNOWN = "Door status unknown";
export const OPEN_LONG_MS = 60_000;
export function lookOf(device, now = Date.now()) {
  const look = STATUS[device.status] ?? STATUS.unknown;
  if (look === STATUS.unknown && device.doorNote)
    return { ...look, label: DOOR_UNKNOWN };
  const long =
    device.status === "open" &&
    device.openSince &&
    now - Date.parse(device.openSince) >= OPEN_LONG_MS;
  return long
    ? { ...look, label: "Open for over a minute", tone: "long" }
    : look;
}

export const openMinutes = ({ status, openSince }, now = Date.now()) =>
  status === "open" && openSince
    ? Math.max(0, Math.floor((now - Date.parse(openSince)) / 60_000))
    : 0;

export function useLook(device) {
  const [tick, rerender] = useState(0);
  const { status, openSince } = device;
  useEffect(() => {
    if (status !== "open" || !openSince) return;
    const due = 60_000 - ((Date.now() - Date.parse(openSince)) % 60_000);
    const timer = setTimeout(() => rerender((n) => n + 1), due + 50);
    return () => clearTimeout(timer);
  }, [status, openSince, tick]);
  return lookOf(device);
}

export const hhmm = (iso) =>
  new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

export function describeEntry(e, t) {
  switch (e.result) {
    case 0:
      return e.source === "c"
        ? t("Unknown or blocked card")
        : e.source === "p"
          ? t("PIN refused")
          : t("Refused");
    case 1:
      return e.source === "c" ? t("Opened with card") : t("Opened with PIN");
    case 2:
      return t("Card added by tapping it on the keypad");
    case 3:
      return e.value
        ? t("Flat {flat} called", { flat: e.value })
        : t("Visitor called a flat");
    case 4:
      return e.source === "r"
        ? t("Opened from the app")
        : e.source === "x"
          ? t("Opened with exit button")
          : e.source === "b"
            ? t("Opened over Bluetooth")
            : t("Opened for a visitor");
    case 5:
      return t("Alarm");
    default:
      return t("Information");
  }
}

export function eventText(device, t) {
  if (device.status === "offline")
    return device.lastSeenAt
      ? t("No connection since {time}", { time: hhmm(device.lastSeenAt) })
      : t("No connection");
  if (device.status === "unknown")
    return t(device.doorNote ?? "Checking connection…");
  if (device.status === "unlocked")
    return t("Lock released, the gate has not been pushed open");
  const e = device.last;
  if (!e) return t(STATUS[device.status]?.label ?? "");
  return e.time
    ? t("{event} at {time}", { event: describeEntry(e, t), time: hhmm(e.time) })
    : describeEntry(e, t);
}
