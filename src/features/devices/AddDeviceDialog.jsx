import { useState } from "react";
import Dialog from "../../components/Dialog";
import {
  useAddDeviceMutation,
  useAddLocationMutation,
  useClaimByButtonMutation,
  useClaimByCodeMutation,
  useGetLocationsQuery,
} from "./devicesApi";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

const NEW = "new";
const empty = {
  name: "",
  locationId: "",
  newLocation: "",
  code: "",
  url: "http://",
  username: "admin",
  password: "",
};

const MODES = [
  ["code", "Claim code"],
  ["button", "Gate button"],
  ...(import.meta.env.DEV ? [["lan", "Address (dev)"]] : []),
];

// inline: the same form inside a page (the install guide), claiming only.
export default function AddDeviceDialog({ open, onClose, onAdded, inline = false }) {
  const { data: locations = [] } = useGetLocationsQuery();
  const [addLocation, locState] = useAddLocationMutation();
  const [addDevice, devState] = useAddDeviceMutation();
  const [claimCode, codeState] = useClaimByCodeMutation();
  const [claimButton, buttonState] = useClaimByButtonMutation();
  const [form, setForm] = useState(empty);
  const [mode, setMode] = useState("code");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const t = useT();
  const locationId =
    form.locationId || (locations.length ? String(locations[0].id) : NEW);
  const states = { code: codeState, button: buttonState, lan: devState };
  const busy = locState.isLoading || states[mode].isLoading;
  const error = states[mode].error || locState.error;

  const close = () => {
    setForm(empty);
    setMode("code");
    Object.values(states).forEach((s) => s.reset());
    locState.reset();
    onClose?.();
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      const locId =
        locationId === NEW
          ? (await addLocation({ name: form.newLocation }).unwrap()).id
          : Number(locationId);
      const base = { name: form.name, locationId: locId };
      let added;
      if (mode === "code")
        added = await claimCode({ ...base, code: form.code }).unwrap();
      else if (mode === "button") added = await claimButton(base).unwrap();
      else
        added = await addDevice({
          ...base,
          url: form.url,
          username: form.username,
          password: form.password,
        }).unwrap();
      close();
      onAdded?.(added);
    } catch {
      /* shown below */
    }
  };

  const modes = inline ? MODES.filter(([m]) => m !== "lan") : MODES;
  const body = (
      <form className="stack" onSubmit={submit}>
        <div
          className="segmented"
          style={{ "--n": modes.length }}
          role="radiogroup"
          aria-label={t("How to add the gate")}
        >
          {modes.map(([value, label]) => (
            <label key={value} className="segmented-item">
              <input
                type="radio"
                name="how"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              <span className="choice-label">{t(label)}</span>
            </label>
          ))}
        </div>
        {mode === "code" && (
          <label className="field">
            {t("Claim code")}
            <input
              value={form.code}
              onChange={set("code")}
              placeholder="K7M3-PQ9XRT"
              required
              minLength={6}
              maxLength={20}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
            <span className="hint">
              {t("On the sticker inside the gate's box.")}
            </span>
          </label>
        )}
        {mode === "button" && (
          <ol className="steps">
            <li>
              {t(
                "Briefly press the button inside the gate (under 2 seconds). The keypad beeps once.",
              )}
            </li>
            <li>
              {t("Within 2 minutes, from the same Wi-Fi as the gate, tap Add.")}
            </li>
          </ol>
        )}
        <label className="field">
          {t("Name")}
          <input
            value={form.name}
            onChange={set("name")}
            placeholder="Main Gate"
            required
            maxLength={60}
          />
        </label>
        <label className="field">
          {t("Location")}
          <select value={locationId} onChange={set("locationId")}>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
            <option value={NEW}>{t("New location…")}</option>
          </select>
        </label>
        {locationId === NEW && (
          <label className="field">
            {t("New location name")}
            <input
              value={form.newLocation}
              onChange={set("newLocation")}
              placeholder="Alex"
              required
              maxLength={60}
            />
          </label>
        )}
        {mode === "lan" && (
          <>
            <label className="field">
              {t("Device address")}
              <input
                value={form.url}
                onChange={set("url")}
                placeholder="http://192.168.1.166"
                required
                inputMode="url"
              />
            </label>
            <div className="row-2">
              <label className="field">
                {t("User")}
                <input
                  value={form.username}
                  onChange={set("username")}
                  required
                  autoComplete="off"
                />
              </label>
              <label className="field">
                {t("Web password")}
                <input
                  type="password"
                  value={form.password}
                  onChange={set("password")}
                  required
                  autoComplete="new-password"
                />
              </label>
            </div>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {t(errorMessage(error))}
          </p>
        )}
        {inline ? (
          <button className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? t("Claiming…") : t("Claim")}
          </button>
        ) : (
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="btn btn-primary" disabled={busy}>
              {busy ? t("Adding…") : t("Add")}
            </button>
          </div>
        )}
      </form>
  );
  if (inline) return body;
  return (
    <Dialog open={open} title={t("Add device")} onClose={close}>
      {body}
    </Dialog>
  );
}
