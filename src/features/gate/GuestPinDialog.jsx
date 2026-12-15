import { useState } from "react";
import Dialog from "../../components/Dialog";
import { useAddGuestPinMutation } from "./gateApi";
import { errorMessage } from "../../app/api";
import { generatePin } from "./pin";
import { useT } from "../../i18n";

const toLocalInput = (d) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

function defaultExpiry() {
  const sixPm = new Date();
  sixPm.setHours(18, 0, 0, 0);
  return toLocalInput(
    sixPm > new Date() ? sixPm : new Date(Date.now() + 24 * 3600e3),
  );
}

export default function GuestPinDialog({ device, open, onClose }) {
  const [add, { isLoading, error, reset }] = useAddGuestPinMutation();
  const [form, setForm] = useState(() => ({
    name: "",
    pin: generatePin(device.rules),
    expires: defaultExpiry(),
  }));
  const { min, max } = device.rules.pinLength;
  const t = useT();

  const close = () => {
    setForm({
      name: "",
      pin: generatePin(device.rules),
      expires: defaultExpiry(),
    });
    reset();
    onClose();
  };
  const submit = async (e) => {
    e.preventDefault();
    try {
      await add({
        deviceId: device.id,
        name: form.name,
        pin: form.pin,
        ...(form.expires && {
          expiresAt: new Date(form.expires).toISOString(),
        }),
      }).unwrap();
      close();
    } catch {
      /* shown below */
    }
  };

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
            maxLength={80}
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
            {t("Works once. On the keypad: type the PIN, then #.")}
          </span>
        </div>
        <label className="field">
          {t("Expires")}
          <input
            type="datetime-local"
            value={form.expires}
            min={toLocalInput(new Date())}
            onChange={(e) => setForm({ ...form, expires: e.target.value })}
          />
          <span className="hint">{t("Leave empty for no expiry.")}</span>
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
