export const STATUS = {
  closed: { label: "Closed", tone: "closed" },
  open: { label: "Open", tone: "open", openIcon: true },
  unlocked: { label: "Unlocked, still closed", tone: "unlocked" },
  offline: { label: "Offline", tone: "offline" },
  unknown: { label: "Checking…", tone: "offline" },
};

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
  if (device.status === "unknown") return t("Checking connection…");
  if (device.status === "unlocked")
    return t("Lock released, the gate has not been pushed open");
  const e = device.last;
  if (!e) return t(STATUS[device.status]?.label ?? "");
  return e.time
    ? t("{event} at {time}", { event: describeEntry(e, t), time: hhmm(e.time) })
    : describeEntry(e, t);
}
