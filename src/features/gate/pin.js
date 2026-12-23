export function generatePin(rules) {
  const { min = 4, max = 8 } = rules?.pinLength ?? {};
  const len = Math.min(Math.max(6, min), max);
  for (;;) {
    const digits = crypto.getRandomValues(new Uint32Array(len));
    const pin = Array.from(digits, (n) => n % 10).join("");
    if (rules?.duress !== "reversedPin" || [...pin].reverse().join("") !== pin)
      return pin;
  }
}

const hhmm = (d) =>
  d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const isToday = (d) => d.toDateString() === new Date().toDateString();
export const timeOf = (iso) => hhmm(new Date(iso));
export const isTodayIso = (iso) => isToday(new Date(iso));

export function guestRule(g, t, show) {
  if (g.oneUse !== false && !g.startsAt)
    return g.expiresAt
      ? t("One use, expires {when}", { when: show(g.expiresAt) })
      : t("One use, no expiry");
  return [
    t(g.oneUse === false ? "Works many times" : "One use"),
    g.startsAt && t("from {when}", { when: show(g.startsAt) }),
    g.expiresAt
      ? t("until {when}", { when: show(g.expiresAt) })
      : t("no expiry"),
  ]
    .filter(Boolean)
    .join(" · ");
}

export const when = (iso, t) => {
  const d = new Date(iso);
  return isToday(d)
    ? t("today {time}", { time: hhmm(d) })
    : `${d.toLocaleDateString([], { day: "numeric", month: "short" })} ${hhmm(d)}`;
};

export const hoursText = (h, t) =>
  h % 24
    ? t("{n} hours", { n: h })
    : t(h === 24 ? "1 day" : "{n} days", { n: h / 24 });
