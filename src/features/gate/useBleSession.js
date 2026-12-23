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
    last: null,
    keypad: s.kp ?? null,
    cloud: { connected: !!s.online },
    gateOffline: !s.online,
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

  const stop = () => {
    turn.current++;
    session.current?.close();
    session.current = null;
    setView(OFF);
  };

  useEffect(() => {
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

  const failure = (err, fallback = t("Could not open over Bluetooth")) => {
    if (err.name === "NotFoundError") return null;
    if (err.reason) return refused(err.reason);
    return {
      bad: true,
      text:
        err.message === "no chooser"
          ? t("This browser can't show nearby gates. Use Chrome or Edge.")
          : err.message === "offline"
            ? t("Get online once to prepare Bluetooth for this gate.")
            : fallback,
    };
  };

  const openOnce = async (pass, known) => {
    try {
      const r = await openOverBluetooth(pass, { phone: known });
      return r.ok ? opened() : refused(r.reason);
    } catch (err) {
      return err.message === "timeout" ? noAnswer() : failure(err);
    }
  };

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

  const start = async (thenOpen, quiet = false) => {
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    setView({ ...OFF, state: "connecting" });
    let pass;
    try {
      pass = await getPass(deviceId);
      const s = await startSession(pass, {
        phone: phone.current,
        quiet,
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
      if (!current() || document.hidden) {
        s.close();
        if (current()) setView(OFF);
        return null;
      }
      session.current = s;
      phone.current = s.phone;
      return thenOpen ? await openInSession() : null;
    } catch (err) {
      if (!current()) return null;
      if (quiet) {
        setView(OFF);
        return null;
      }
      if (err.message === "no session" && !document.hidden) {
        if (!thenOpen) phone.current = err.phone;
        const r = thenOpen
          ? await openOnce(pass, err.phone)
          : {
              text: t(
                "This gate can't show live status over Bluetooth. Open still works.",
              ),
            };
        if (current()) setView({ ...OFF, once: true });
        return r;
      }
      phone.current = null;
      setView(OFF);
      return thenOpen
        ? failure(err)
        : failure(err, t("Could not connect over Bluetooth"));
    }
  };

  const connect = async () => {
    setSaid(null);
    const r = await start(false);
    if (r) setSaid(r);
  };

  const tryConnect = () =>
    navigator.bluetooth?.getDevices && !session.current
      ? start(false, true)
      : null;
  const prepare = () => getPass(deviceId).catch(() => {});

  const open = async () => {
    setBusy(true);
    setSaid(null);
    const r = await (session.current ? openInSession() : start(true));
    setSaid(r);
    if (!r || r.bad) return setBusy(false);
    setTimeout(() => {
      setSaid((now) => (now === r ? null : now));
      setBusy(false);
    }, 4000);
  };

  const close = () => {
    stop();
    setSaid(null);
  };

  const request = async (ep, args) => {
    if (!session.current) throw new Error("offline");
    return session.current.request(ep, args);
  };

  return {
    ...view,
    busy,
    said,
    connect,
    tryConnect,
    prepare,
    open,
    close,
    request,
  };
}
