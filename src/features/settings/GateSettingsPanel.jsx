import { useState } from "react";
import { useGetDevicesQuery } from "../devices/devicesApi";
import { useGetDeviceQuery, useGetDeviceSystemQuery } from "../gate/gateApi";
import KeypadSettings from "./KeypadSettings";
import SystemSection from "./SystemSections";
import { BluButtons, Health, KeypadTools } from "./SystemExtras";
import { scopeOf, canDo } from "../gate/can";
import { useT } from "../../i18n";

const SYSTEM = ["network", "bluetooth", "time"];
const SECTIONS = {
  network: "Network",
  bluetooth: "Bluetooth",
  alarms: "Alarms & sounds",
  time: "Time",
  cloud: "Cloud",
  device: "Device",
  lock: "Lock & door",
  keypad: "Keypad & codes",
  blu: "BLU buttons",
};

export const installerHere = (device) =>
  !!device.rules?.features?.installerSettings &&
  (device.role === "INSTALLER" || !!device.adminView);

export const hasGateSettings = (device) =>
  canDo(
    device,
    "securitySettings",
    "alarmSettings",
    "lockSettings",
    "restart",
    "backup",
  );

// system: the gate's GET system reply, once loaded. A part the gate refused for this login is null: no section.
export function sectionsFor(device, group, extra = {}, system) {
  const all = (p) => scopeOf(device, p) === "all";
  const sys = !!device.rules?.features?.network;
  const can = {
    network: sys,
    blu: sys && installerHere(device),
    bluetooth: sys,
    time: sys,
    alarms: all("alarmSettings"),
    cloud: !!device.gateId,
    device: !device.adminView,
    lock: all("lockSettings") || !!extra.lock,
    keypad: all("securitySettings") || !!extra.keypad,
  };
  const keys =
    group === "installer"
      ? ["lock", "keypad", "blu"]
      : installerHere(device)
        ? ["network", "bluetooth", "cloud", "alarms", "time", "device"]
        : [
            "network",
            "bluetooth",
            "cloud",
            "alarms",
            "time",
            "lock",
            "keypad",
            "device",
          ];
  return keys.filter(
    (k) => can[k] && !(SYSTEM.includes(k) && system && !system[k]),
  );
}

const useSystem = (device) =>
  useGetDeviceSystemQuery(device?.id, {
    skip: !device?.online || !device?.rules?.features?.network,
  }).data;

export default function GateSettingsPanel({
  device,
  group = "settings",
  extra = {},
}) {
  const t = useT();
  const keys = sectionsFor(device, group, extra, useSystem(device));
  const [picked, setPicked] = useState(null);
  const section = keys.includes(picked) ? picked : keys[0];
  if (!section) return null;
  return (
    <div className="admin-settings gate-settings">
      <nav
        className="section-nav side-menu"
        aria-label={t("Settings sections")}
      >
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            aria-current={k === section ? "page" : undefined}
            onClick={() => setPicked(k)}
          >
            {t(SECTIONS[k])}
          </button>
        ))}
      </nav>
      <SectionBody device={device} section={section} extra={extra} />
    </div>
  );
}

function SectionBody({ device, section, extra = {}, alone = false }) {
  return (
    <div className="stack">
      {SYSTEM.includes(section) && (
        <SystemSection device={device} section={section} />
      )}
      {section === "device" && <Health device={device} />}
      {section === "blu" && <BluButtons device={device} installer />}
      {/* always mounted: unsaved edits survive switching sections */}
      <KeypadSettings
        key={device.id}
        device={device}
        section={section}
        alone={alone}
      />
      {section === "keypad" && <KeypadTools device={device} />}
      {extra[section]}
    </div>
  );
}

function SectionBlock({ device, section }) {
  const t = useT();
  const id = `gs-${device.id}-${section}`;
  return (
    <section className="stack settings-block" aria-labelledby={id}>
      <h3 id={id} className="section-title">
        {t(SECTIONS[section])}
      </h3>
      <SectionBody device={device} section={section} alone />
    </section>
  );
}

function GateSections({ id }) {
  const t = useT();
  const { data: device } = useGetDeviceQuery(id);
  const system = useSystem(device);
  if (!device || !hasGateSettings(device)) return null;
  const installer = installerHere(device)
    ? sectionsFor(device, "installer")
    : [];
  return (
    <>
      {sectionsFor(device, "settings", {}, system).map((k) => (
        <SectionBlock key={k} device={device} section={k} />
      ))}
      {installer.length > 0 && (
        <>
          <h2 className="sections-group">{t("Installer")}</h2>
          {installer.map((k) => (
            <SectionBlock key={k} device={device} section={k} />
          ))}
        </>
      )}
    </>
  );
}

export function GateSettingsMenu() {
  const t = useT();
  const { data: devices = [] } = useGetDevicesQuery();
  const gates = devices.filter((d) => hasGateSettings(d));
  const [picked, setPicked] = useState(null);
  if (!gates.length) return null;
  const id = gates.some((d) => d.id === picked) ? picked : gates[0].id;
  return (
    <section
      className="stack-lg narrow-page"
      aria-labelledby="gate-settings-title"
    >
      <h2 id="gate-settings-title">{t("Gate settings")}</h2>
      {gates.length > 1 && (
        <div className="group">
          <label className="set-row">
            <span>{t("Gate")}</span>
            <select
              value={id}
              onChange={(e) => setPicked(Number(e.target.value))}
            >
              {gates.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <GateSections key={id} id={id} />
    </section>
  );
}
