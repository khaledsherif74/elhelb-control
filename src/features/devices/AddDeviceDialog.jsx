import { useState } from "react";
import Dialog from "../../components/Dialog";
import {
  useAddDeviceMutation,
  useAddLocationMutation,
  useGetLocationsQuery,
  useLazyDiscoverDevicesQuery,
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
  bridgeId: null,
  uid: null,
};

function FoundGates({ onPick, picked }) {
  const t = useT();
  const [search, { data: found, isFetching, error }] =
    useLazyDiscoverDevicesQuery();
  return (
    <div className="stack found-gates">
      <button
        type="button"
        className="btn btn-outline"
        onClick={() => search()}
        disabled={isFetching}
      >
        {isFetching ? t("Searching…") : t("Search the network")}
      </button>
      {error && (
        <p className="error small" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      {found && !isFetching && found.length === 0 && (
        <p className="hint">{t("No gates found. Enter the address below.")}</p>
      )}
      {found?.length > 0 && (
        <ul className="group" role="list" aria-label={t("Gates found")}>
          {found.map((g) => (
            <li key={`${g.bridgeId}${g.uid}`}>
              <button
                type="button"
                className={`set-row found-row${picked === g.uid ? " picked" : ""}`}
                disabled={!!g.deviceId}
                aria-pressed={picked === g.uid}
                onClick={() => onPick(g)}
              >
                <span className="alarm-text">
                  <span>{g.name || t("Gate Controller")}</span>
                  <span className="muted small">
                    {[
                      g.uid,
                      g.firmware && `v${g.firmware}`,
                      new URL(g.url).host,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="muted small">
                  {g.deviceId
                    ? t("Already added")
                    : picked === g.uid
                      ? t("Picked")
                      : t("Use")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AddDeviceDialog({ open, onClose }) {
  const { data: locations = [] } = useGetLocationsQuery();
  const [addLocation, locState] = useAddLocationMutation();
  const [addDevice, devState] = useAddDeviceMutation();
  const [form, setForm] = useState(empty);
  const set = (k) => (e) =>
    setForm({
      ...form,
      [k]: e.target.value,
      ...(k === "url" && { bridgeId: null, uid: null }),
    });
  const t = useT();
  const locationId =
    form.locationId || (locations.length ? String(locations[0].id) : NEW);
  const busy = locState.isLoading || devState.isLoading;
  const error = devState.error || locState.error;

  const close = () => {
    setForm(empty);
    devState.reset();
    locState.reset();
    onClose();
  };

  const pick = (g) =>
    setForm({
      ...form,
      name: form.name || g.name,
      url: g.url,
      bridgeId: g.bridgeId,
      uid: g.uid,
    });

  const submit = async (e) => {
    e.preventDefault();
    try {
      const locId =
        locationId === NEW
          ? (await addLocation({ name: form.newLocation }).unwrap()).id
          : Number(locationId);
      await addDevice({
        name: form.name,
        locationId: locId,
        url: form.url,
        username: form.username,
        password: form.password,
        ...(form.bridgeId && { bridgeId: form.bridgeId }),
      }).unwrap();
      close();
    } catch {
      /* shown below */
    }
  };

  return (
    <Dialog open={open} title={t("Add device")} onClose={close}>
      <form className="stack" onSubmit={submit}>
        <FoundGates onPick={pick} picked={form.uid} />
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
        <label className="field">
          {t("Device address")}
          <input
            value={form.url}
            onChange={set("url")}
            placeholder="http://192.168.1.166"
            required
            inputMode="url"
          />
          <span className="hint">
            {t("Its address on the building Wi-Fi.")}
          </span>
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
        <p className="hint">
          {t("We check that the app can reach the device before saving.")}
        </p>
        {error && (
          <p className="error" role="alert">
            {t(errorMessage(error))}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? t("Checking device…") : t("Save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
