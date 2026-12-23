import { useState } from "react";
import Dialog from "../../components/Dialog";
import { useAddGuestPinMutation } from "./gateApi";
import { errorMessage } from "../../app/api";
import { generatePin, guestRule, hoursText } from "./pin";
import { useT } from "../../i18n";

const toLocalInput = (d) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

const HOUR = 3600e3;
function defaultExpiry(maxHours = 24) {
  const sixPm = new Date();
  sixPm.setHours(18, 0, 0, 0);
  const day = sixPm > new Date() ? +sixPm : Date.now() + 24 * HOUR;
  return toLocalInput(new Date(Math.min(day, Date.now() + maxHours * HOUR)));
}

async function sharePin(device, created, setNote, t) {
  const rule = guestRule(created, t, (iso) => new Date(iso).toLocaleString());
  const text = t(
    "PIN for {gate}: {pin}# (type it on the keypad, then #). {rule}",
    {
      gate: device.name,
      pin: created.pin,
      rule,
    },
  );
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      setNote(t("Copied"));
    }
  } catch {
    /* share sheet closed */
  }
}

export default function GuestPinDialog({ device, open, onClose }) {
  const [add, { isLoading, error, reset }] = useAddGuestPinMutation();
  const maxHours =
    device.role === "MEMBER" && !device.admin
      ? device.limits?.guestHours
      : undefined;
  const blank = () => ({
    name: "",
    pin: generatePin(device.rules),
    starts: "",
    expires: defaultExpiry(maxHours),
    oneUse: true,
  });
  const [form, setForm] = useState(blank);
  const [created, setCreated] = useState(null);
  const [note, setNote] = useState("");
  const { min, max } = device.rules.pinLength;
  const t = useT();
  const dates = !!device.rules?.features?.guestDates;

  const close = () => {
    setForm(blank());
    setCreated(null);
    setNote("");
    reset();
    onClose();
  };
  const submit = async (e) => {
    e.preventDefault();
    try {
      const res = await add({
        deviceId: device.id,
        name: form.name,
        pin: form.pin,
        ...(form.expires && {
          expiresAt: new Date(form.expires).toISOString(),
        }),
        ...(form.starts && {
          startsAt: new Date(form.starts).toISOString(),
        }),
        ...(!form.oneUse && { oneUse: false }),
      }).unwrap();
      setCreated(res);
    } catch {
      /* shown below */
    }
  };

  if (created)
    return (
      <Dialog open={open} title={t("Guest PIN ready")} onClose={close}>
        <div className="stack">
          <p className="hint">
            {t("This is the only time the PIN is shown. Share it now.")}
          </p>
          <span
            className="pin-badge"
            style={{ fontSize: "1.6rem", alignSelf: "center" }}
          >
            {created.pin}
          </span>
          <span className="muted small" style={{ textAlign: "center" }}>
            {t("{name}: type the PIN, then #.", { name: created.name })}
          </span>
          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => sharePin(device, created, setNote, t)}
            >
              {note || t("Share")}
            </button>
            <button type="button" className="btn btn-primary" onClick={close}>
              {t("Done")}
            </button>
          </div>
        </div>
      </Dialog>
    );

  return (
    <Dialog open={open} title={t("New guest PIN")} onClose={close}>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          {t("Name")}
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={t("Delivery")}
            required
            maxLength={40}
          />
        </label>
        <div className="field">
          <label htmlFor="guest-pin">{t("PIN (digits only)")}</label>
          <div className="input-row">
            <input
              id="guest-pin"
              value={form.pin}
              inputMode="numeric"
              pattern={`\\d{${min},${max}}`}
              required
              title={t("{min}-{max} digits", { min, max })}
              onChange={(e) =>
                setForm({ ...form, pin: e.target.value.replace(/\D/g, "") })
              }
            />
            <button
              type="button"
              className="btn btn-outline"
              onClick={() =>
                setForm({ ...form, pin: generatePin(device.rules) })
              }
            >
              {t("Generate")}
            </button>
          </div>
          <span className="hint">
            {t(
              form.oneUse
                ? "Works once. On the keypad: type the PIN, then #."
                : "On the keypad: type the PIN, then #.",
            )}
          </span>
        </div>
        {dates && (
          <>
            <label className="set-row">
              <span>{t("Works once only")}</span>
              <input
                type="checkbox"
                className="switch"
                checked={form.oneUse}
                onChange={(e) => setForm({ ...form, oneUse: e.target.checked })}
              />
            </label>
            <label className="field">
              {t("Starts")}
              <input
                type="datetime-local"
                value={form.starts}
                max={form.expires || undefined}
                onChange={(e) => setForm({ ...form, starts: e.target.value })}
              />
              <span className="hint">{t("Leave empty to start now.")}</span>
            </label>
          </>
        )}
        <label className="field">
          {t("Expires")}
          <input
            type="datetime-local"
            value={form.expires}
            min={form.starts || toLocalInput(new Date())}
            max={
              maxHours &&
              toLocalInput(
                new Date(
                  +(form.starts ? new Date(form.starts) : new Date()) +
                    maxHours * HOUR,
                ),
              )
            }
            required={!form.oneUse || !!maxHours}
            onChange={(e) => setForm({ ...form, expires: e.target.value })}
          />
          <span className="hint">
            {maxHours
              ? t("A guest PIN can last {time} here.", {
                  time: hoursText(maxHours, t),
                })
              : t(
                  form.oneUse
                    ? "Leave empty for no expiry."
                    : "A PIN that works more than once needs an end date.",
                )}
          </span>
        </label>
        {error && (
          <p className="error" role="alert">
            {t(errorMessage(error))}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="btn btn-primary" disabled={isLoading}>
            {isLoading ? t("Saving…") : t("Save PIN")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
