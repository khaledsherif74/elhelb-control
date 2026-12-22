import { useEffect, useRef, useState } from "react";
import { useIssuePassMutation } from "./gateApi";
import {
  bleSupported,
  openOverBluetooth,
  savedPass,
  savePass,
} from "./bleOpen";
import { startSession } from "./bleSession";
import { useT } from "../../i18n";

export const canUseBle = (device) =>
  !device.adminView &&
  !!device.gateId &&
  device.can?.openGate !== "none" &&
  !!device.rules?.features?.ble &&
  bleSupported();

function useBlePass() {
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

const OFF = { state: "off", status: null };

export function useBleSession(deviceId) {
  const t = useT();
  const getPass = useBlePass();
  const [view, setView] = useState(OFF);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(null);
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

  const refused = (reason) => ({
    bad: true,
    text: t("The gate said: {reason}", { reason }),
  });
  const opened = () => ({ text: t("Opened over Bluetooth") });
  const noAnswer = () => ({
    bad: true,
    text: t("The gate did not respond. Check it before trying again."),
  });

  const failure = (err) => {
    if (err.name === "NotFoundError") return null; // closed the list
    if (err.reason) return refused(err.reason);
    return {
      bad: true,
      text:
        err.message === "no chooser"
          ? t("This browser can't show nearby gates. Use Chrome or Edge.")
          : err.message === "offline"
            ? t("Get online once to prepare Bluetooth for this gate.")
            : t("Could not open over Bluetooth"),
    };
  };

  // Gates before v30 have no session: open once and disconnect.
  const openOnce = async (pass, known) => {
    try {
      const r = await openOverBluetooth(pass, { phone: known });
      return r.ok ? opened() : refused(r.reason);
    } catch (err) {
      return err.message === "timeout" ? noAnswer() : failure(err);
    }
  };

  // Never retried: after a timeout the gate may have opened.
  const openInSession = async () => {
    try {
      const a = await session.current.request("open");
      return a.status === 200
        ? opened()
        : refused(a.body?.error ?? a.body?.code ?? a.status);
    } catch {
      return noAnswer();
    }
  };

  const connectAndOpen = async () => {
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    setView({ ...OFF, state: "connecting" });
    let pass;
    try {
      pass = await getPass(deviceId);
      const s = await startSession(pass, {
        phone: phone.current,
        onStatus: (status) =>
          current() &&
          setView({ state: "on", status: { ...status, at: Date.now() } }),
        onEnd: () => {
          if (!current()) return;
          session.current = null;
          setView(OFF);
          setSaid({ bad: true, text: t("Bluetooth disconnected") });
        },
      });
      // Left the page while connecting: don't open behind the user's back.
      if (!current() || document.hidden) {
        s.close();
        if (current()) setView(OFF);
        return null;
      }
      session.current = s;
      phone.current = s.phone;
      return await openInSession();
    } catch (err) {
      if (!current()) return null;
      if (err.message === "no session" && !document.hidden) {
        const r = await openOnce(pass, err.phone);
        if (current()) setView(OFF);
        return r;
      }
      phone.current = null; // the next try shows the list again
      setView(OFF);
      return failure(err);
    }
  };

  const open = async () => {
    setBusy(true);
    setSaid(null);
    const r = await (session.current ? openInSession() : connectAndOpen());
    setSaid(r);
    if (!r || r.bad) return setBusy(false);
    // Stays off while the lock is released, so extra taps don't open again.
    setTimeout(() => {
      setSaid((now) => (now === r ? null : now));
      setBusy(false);
    }, 4000);
  };

  return { ...view, busy, said, open };
}
