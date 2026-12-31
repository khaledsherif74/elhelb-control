import {
  useGetPrefsQuery,
  useSetPrefMutation,
} from "../notifications/notificationsApi";
import { useT } from "../../i18n";

const EVENT = {
  userOpened: "Someone opened the gate",
  doorOpened: "Door opened",
  doorClosed: "Door closed",
  doorForced: "Door forced",
  doorLeftOpen: "Door left open",
  unlockedNobody: "Unlocked, nobody entered",
  keypadTamper: "Keypad tamper",
  keypadOffline: "Keypad offline",
  doorSensor: "Door sensor not heard",
  duress: "Duress PIN",
  keypadLocked: "Keypad locked after wrong PINs",
  installerMode: "Installer mode started",
  gateOffline: "Gate offline",
  gateRestarted: "Gate restarted",
  visitorCalling: "Visitor calling a flat",
  guestPinUsed: "Guest PIN used",
  familyArrived: "Family member arrived",
  renterEndSoon: "Renter end date coming soon",
  renterEnded: "Renter ended",
  bluBattery: "BLU button battery low",
};

export default function NotificationPrefs() {
  const t = useT();
  const { data: prefs = [] } = useGetPrefsQuery();
  const [save] = useSetPrefMutation();
  if (!prefs.length) return null;
  return (
    <section className="settings-section">
      <ul className="group" role="list">
        {prefs.map((p) => (
          <li key={p.event} className="set-row">
            <span>{t(EVENT[p.event])}</span>
            <select
              aria-label={t(EVENT[p.event])}
              value={p.mode}
              onChange={(e) => save({ event: p.event, mode: e.target.value })}
            >
              <option value="off">{t("Off")}</option>
              <option value="quiet">{t("Quiet")}</option>
              <option value="loud">{t("Loud")}</option>
            </select>
          </li>
        ))}
      </ul>
      <p className="group-foot">
        {t(
          "Only events your role can see are listed. Visitor calls are for your own flat.",
        )}
      </p>
    </section>
  );
}
