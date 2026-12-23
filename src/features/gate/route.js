import { useSyncExternalStore } from "react";
import { canUseBle } from "./useBleSession";

const KEY = "gate-route";
export const ROUTE_NAME = {
  cloud: "Cloud",
  local: "Local",
  bluetooth: "Bluetooth",
};
export function routePref() {
  try {
    const v = localStorage.getItem(KEY);
    return ROUTE_NAME[v] ? v : "auto";
  } catch {
    return "auto";
  }
}
export function saveRoutePref(v) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* storage blocked: stays automatic */
  }
}

const serverRoute = (device) =>
  device.gateId && !device.lan ? "cloud" : "local";

export function pickRoute(device, { ble, down, pref }) {
  const server = serverRoute(device);
  if (pref === "auto")
    return {
      route:
        ble.state !== "off" || ble.once || (down && canUseBle(device))
          ? "bluetooth"
          : server,
    };
  const usable = pref === "bluetooth" ? canUseBle(device) : pref === server;
  return { route: pref, missing: !usable };
}

const watch = (fn) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};
export const useOnline = () =>
  useSyncExternalStore(watch, () => navigator.onLine !== false);
