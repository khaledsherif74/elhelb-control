import { useEffect, useRef, useState } from "react";
import { useIssuePassMutation } from "./gateApi";
import { bleSupported, savedPass, savePass } from "./bleOpen";
import { startSession } from "./bleSession";
import { useT } from "../../i18n";

export const canUseBle = (device) =>
  !device.adminView &&
  !!device.gateId &&
  device.can?.openGate !== "none" &&
  !!device.rules?.features?.ble &&
  bleSupported();

export function useBlePass() {
  const [issue] = useIssuePassMutation();
  return async (deviceId) => {
    const saved = savedPass(deviceId);
    if (saved) return saved;
    try {
      const p = await issue(deviceId).unwrap();
      savePass(deviceId, p);
      return p;
    } catch {
      throw new Error("offline");
    }
  };
}

export function bleView(device, s) {
  const open = s.door === "open" || s.door === "ajar";
  return {
    ...device,
    viaBluetooth: true,
    online: true,
    status: open
      ? "open"
      : s.lock === "unlocked"
        ? "unlocked"
        : s.door === "unknown"
          ? "unknown"
          : "closed",
    openSince: open
      ? new Date(s.at - (s.open_since ?? 0) * 1000).toISOString()
      : null,
    last: null, // the cloud's last event may be old
    keypad: s.kp ?? null,
    cloud: { on: true, connected: !!s.online },
    ble: { on: true, mode: "on" },
    alarms: s.alarm ?? 0,
    doorNote:
      s.door === "none"
        ? "This gate has no door sensor"
        : s.door === "unknown"
          ? "Door sensor not heard"
          : null,
  };
}

const OFF = { state: "off", status: null, text: "" };

export function useBleSession(deviceId) {
  const t = useT();
  const getPass = useBlePass();
  const [view, setView] = useState(OFF);
  const session = useRef(null);
  const phone = useRef(null);
  const turn = useRef(0);

  useEffect(() => {
    const stop = () => {
      turn.current++;
      session.current?.close();
      session.current = null;
      setView(OFF);
    };
    const onHide = () => document.hidden && session.current && stop();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stop();
      phone.current = null;
    };
  }, [deviceId]);

  const connect = async () => {
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    setView({ ...OFF, state: "connecting" });
    try {
      const s = await startSession(await getPass(deviceId), {
        phone: phone.current,
        onStatus: (status) =>
          current() &&
          setView({
            state: "on",
            status: { ...status, at: Date.now() },
            text: "",
          }),
        onEnd: () => {
          if (!current()) return;
          session.current = null;
          setView({ ...OFF, text: t("Bluetooth disconnected") });
        },
      });
      if (!current() || document.hidden) {
        s.close();
        if (current()) setView(OFF);
        return;
      }
      session.current = s;
      phone.current = s.phone;
    } catch (err) {
      if (!current()) return;
      phone.current = null; // the next try shows the list again
      setView({
        ...OFF,
        text:
          err.name === "NotFoundError"
            ? ""
            : err.message === "no chooser"
              ? t("This browser can't show nearby gates. Use Chrome or Edge.")
              : err.message === "offline"
                ? t("Get online once to prepare Bluetooth for this gate.")
                : err.message === "no session"
                  ? t("This gate can't show its status over Bluetooth yet")
                  : err.reason
                    ? t("The gate said: {reason}", { reason: err.reason })
                    : t("Could not connect over Bluetooth"),
      });
    }
  };

  // Never retried: after a timeout the gate may have opened.
  const open = async () => {
    try {
      const a = await session.current.request("open");
      return a.status === 200
        ? { text: t("Opened over Bluetooth") }
        : {
            bad: true,
            text: t("The gate said: {reason}", {
              reason: a.body?.error ?? a.body?.code ?? a.status,
            }),
          };
    } catch {
      return {
        bad: true,
        text: t("The gate did not respond. Check it before trying again."),
      };
    }
  };

  return { ...view, connect, open };
}
