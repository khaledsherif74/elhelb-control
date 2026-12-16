import { useState } from "react";
import Dialog from "../../components/Dialog";
import CloudLinkKey from "./CloudLinkKey";
import {
  useAddCloudDeviceMutation,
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
  const [addCloud, cloudState] = useAddCloudDeviceMutation();
  const [form, setForm] = useState(empty);
  // "lan": address on the building network (direct or through the Pi bridge).
  // "cloud": firmware v27 dials out to the server; no Pi. The key is shown once after saving.
  const [mode, setMode] = useState("lan");
  const [created, setCreated] = useState(null);
  const cloud = mode === "cloud";
  const set = (k) => (e) =>
    setForm({
      ...form,
      [k]: e.target.value,
      ...(k === "url" && { bridgeId: null, uid: null }),
    });
  const t = useT();
  const locationId =
    form.locationId || (locations.length ? String(locations[0].id) : NEW);
  const busy = locState.isLoading || devState.isLoading || cloudState.isLoading;
  const error = (cloud ? cloudState.error : devState.error) || locState.error;

  const close = () => {
    setForm(empty);
    setMode("lan");
    setCreated(null);
    devState.reset();
    cloudState.reset();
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
      if (cloud) {
        const res = await addCloud({ name: form.name, locationId: locId }).unwrap();
        setCreated(res.link);
        return;
      }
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
      {created ? (
        <div className="stack">
          <p>{t("{name} is added. It shows online once the gate connects.", { name: form.name })}</p>
          <CloudLinkKey link={created} />
          <div className="dialog-actions">
            <button type="button" className="btn btn-primary" onClick={close}>
              {t("Done")}
            </button>
          </div>
        </div>
      ) : (
      <form className="stack" onSubmit={submit}>
        <div className="segmented" style={{ "--n": 2 }} role="radiogroup" aria-label={t("How the app reaches the gate")}>
          {[
            ["lan", "Building network"],
            ["cloud", "Cloud link (v27)"],
          ].map(([value, label]) => (
            <label key={value} className="segmented-item">
              <input
                type="radio"
                name="reach"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              <span className="choice-label">{t(label)}</span>
            </label>
          ))}
        </div>
        {cloud ? (
          <p className="hint">
            {t("For gates with firmware v27 and no Pi: the gate connects to the app by itself. You get a key to enter on the gate.")}
          </p>
        ) : (
          <FoundGates onPick={pick} picked={form.uid} />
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
        {!cloud && (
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
        </>
        )}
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
            {busy ? (cloud ? t("Saving…") : t("Checking device…")) : t("Save")}
          </button>
        </div>
      </form>
      )}
    </Dialog>
  );
}
