import { useState } from "react";
import { useUpdateDeviceMutation } from "./gateApi";
import { useGetLocationsQuery } from "../devices/devicesApi";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

export default function GateSettingsTab({ device }) {
  const t = useT();
  const { data: locations = [] } = useGetLocationsQuery();
  const [updateDevice, { isLoading, error }] = useUpdateDeviceMutation();
  const [form, setForm] = useState({
    name: device.name,
    locationId: String(device.location.id),
  });
  const [saved, setSaved] = useState(false);

  const set = (k) => (e) => {
    setSaved(false);
    setForm({ ...form, [k]: e.target.value });
  };

  const submit = async (e) => {
    e.preventDefault();
    const changes = {};
    if (form.name.trim() !== device.name) changes.name = form.name.trim();
    if (Number(form.locationId) !== device.location.id)
      changes.locationId = Number(form.locationId);
    try {
      if (Object.keys(changes).length)
        await updateDevice({ deviceId: device.id, ...changes }).unwrap();
      setSaved(true);
    } catch {
      /* shown below */
    }
  };

  return (
    <form className="group-form" onSubmit={submit} aria-label={t("Settings")}>
      <div className="group">
        <label className="set-row">
          <span>{t("Device name")}</span>
          <input
            value={form.name}
            onChange={set("name")}
            required
            maxLength={60}
          />
        </label>
        <label className="set-row">
          <span>{t("Location")}</span>
          <select value={form.locationId} onChange={set("locationId")}>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="set-row">
          <span>{t("Firmware")}</span>
          <input
            value={device.firmware ? `v${device.firmware}` : "—"}
            readOnly
            tabIndex={-1}
          />
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      {saved && (
        <p className="ok-text" role="status">
          {t("Saved")}
        </p>
      )}
      <div className="dialog-actions">
        <button className="btn btn-primary" disabled={isLoading}>
          {isLoading ? t("Saving…") : t("Save")}
        </button>
      </div>
    </form>
  );
}
