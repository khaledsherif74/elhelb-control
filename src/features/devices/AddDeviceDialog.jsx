import { useState } from "react";
import Dialog from "../../components/Dialog";
import {
  useAddDeviceMutation,
  useAddLocationMutation,
  useClaimByButtonMutation,
  useGetLocationsQuery,
} from "./devicesApi";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

const NEW = "new";
const empty = {
  name: "",
  locationId: "",
  newLocation: "",
  url: "http://",
  username: "admin",
  password: "",
};

const MODES = [
  ["new", "New gate"],
  ["button", "Gate already on Wi-Fi"],
  ...(import.meta.env.DEV ? [["lan", "Address (dev)"]] : []),
];

export default function AddDeviceDialog({
  open,
  onClose,
  onAdded,
  inline = false,
}) {
  const { data: locations = [] } = useGetLocationsQuery();
  const [addLocation, locState] = useAddLocationMutation();
  const [addDevice, devState] = useAddDeviceMutation();
  const [claimButton, buttonState] = useClaimByButtonMutation();
  const [form, setForm] = useState(empty);
  const [mode, setMode] = useState("new");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const t = useT();
  const locationId =
    form.locationId || (locations.length ? String(locations[0].id) : NEW);
  const states = { button: buttonState, lan: devState };
  const busy = locState.isLoading || !!states[mode]?.isLoading;
  const error = states[mode]?.error || locState.error;

  const close = () => {
    setForm(empty);
    setMode("new");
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
      if (mode === "button") added = await claimButton(base).unwrap();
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
      {mode === "new" && (
        <>
          <p>
            <strong>{t("Add it with the phone app")}</strong>
          </p>
          <p>
            {t(
              "Turn the gate on and stand next to it. Open the app on your phone and tap Add a gate: it finds the gate by itself.",
            )}
          </p>
        </>
      )}
      {mode === "button" && (
        <ol className="steps">
          <li>
            {t(
              "Ask your installer to press the small button on the controller, in the gate's electrical box, for less than 2 seconds. The keypad beeps once. Don't open the box yourself: it can have 220 V inside.",
            )}
          </li>
          <li>
            {t("Within 2 minutes, from the same Wi-Fi as the gate, tap Add.")}
          </li>
        </ol>
      )}
      {mode !== "new" && (
        <>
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
        </>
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
        mode !== "new" && (
          <button className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? t("Claiming…") : t("Claim")}
          </button>
        )
      ) : (
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={close}>
            {mode === "new" ? t("Close") : t("Cancel")}
          </button>
          {mode !== "new" && (
            <button className="btn btn-primary" disabled={busy}>
              {busy ? t("Adding…") : t("Add")}
            </button>
          )}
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
