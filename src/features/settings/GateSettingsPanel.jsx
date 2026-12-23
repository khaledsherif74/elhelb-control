import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useGetDevicesQuery } from "../devices/devicesApi";
import { useGetDeviceQuery, useGetDeviceSystemQuery } from "../gate/gateApi";
import InstallerCodes from "./InstallerCodes";
import KeypadSettings from "./KeypadSettings";
import SystemSection from "./SystemSections";
import { BluButtons, Health, KeypadTools } from "./SystemExtras";
import FamilyRules from "./FamilyRules";
import { scopeOf, canDo, installerHere, isManager } from "../gate/can";
import { useT } from "../../i18n";
import { MenuRow } from "../account/AccountPage";
import NotFound from "../../pages/NotFound";
import { SubPage } from "./SubPage";

const SYSTEM = ["network", "bluetooth", "time"];
const SECTIONS = {
  network: "Network",
  bluetooth: "Bluetooth",
  alarms: "Alarms and sounds",
  time: "Time",
  device: "Device",
  lock: "Lock & door",
  keypad: "Keypad & codes",
  blu: "Buttons and door sensors",
};

export const hasGateSettings = (device) =>
  canDo(
    device,
    "securitySettings",
    "alarmSettings",
    "lockSettings",
    "restart",
    "backup",
  );

export function sectionsFor(device, group, extra = {}, system) {
  const all = (p) => scopeOf(device, p) === "all";
  const sys = !!device.rules?.features?.network;
  const can = {
    network: sys,
    blu: sys && installerHere(device),
    bluetooth: sys,
    time: sys,
    alarms: all("alarmSettings"),
    device: !device.adminView,
    lock: all("lockSettings") || !!extra.lock,
    keypad: all("securitySettings") || !!extra.keypad,
  };
  const keys =
    group === "installer"
      ? ["lock", "keypad", "blu"]
      : installerHere(device)
        ? ["network", "bluetooth", "alarms", "time", "device"]
        : [
            "network",
            "bluetooth",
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
  });

export default function GateSettingsPanel({
  device,
  group = "settings",
  extra = {},
}) {
  const t = useT();
  const keys = sectionsFor(device, group, extra, useSystem(device).data);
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
      <SectionBody
        device={device}
        sections={[section]}
        extra={extra[section]}
      />
    </div>
  );
}

function SectionBody({ device, sections, extra }) {
  const t = useT();
  const has = (k) => sections.includes(k);
  return (
    <div className="settings-body">
      {["network", "bluetooth"].filter(has).map((k) => (
        <SystemSection key={k} device={device} section={k} />
      ))}
      {has("family") && <FamilyRules device={device} />}
      {has("blu") && <BluButtons device={device} installer title />}
      {/* always mounted: unsaved edits survive switching sections */}
      <KeypadSettings key={device.id} device={device} sections={sections} />
      {has("time") && (
        <>
          <h3 className="group-title">{t("Time")}</h3>
          <SystemSection device={device} section="time" />
        </>
      )}
      {has("device") && <Health device={device} />}
      {has("keypad") && <KeypadTools device={device} />}
      {has("keypad") &&
        installerHere(device) &&
        device.rules.features.installerCodes && (
          <InstallerCodes device={device} />
        )}
      {extra}
    </div>
  );
}

const PAGES = [
  ["family", "Family and guests", "Rules for flat owners", ["family"]],
  ["network", "Network", "WiFi, hotspot", ["network"]],
  [
    "bluetooth",
    "Bluetooth",
    "Bluetooth, buttons, door sensors",
    ["bluetooth", "blu"],
  ],
  ["lock", "Lock and keypad", "Lock, door, keypad, codes", ["lock", "keypad"]],
  ["alarms", "Alarms and sounds", "On the keypad, for everyone", ["alarms"]],
  ["device", "Device", "Name, time, firmware, restart", ["device", "time"]],
];

function useGatePages(id) {
  const { data: device, error } = useGetDeviceQuery(id, { skip: !id });
  const { data: system, isLoading } = useSystem(device);
  if (!device || !hasGateSettings(device))
    return { device, pages: [], ready: !!device || !!error };
  const shown = [
    ...(device.gateId && isManager(device) ? ["family"] : []),
    ...sectionsFor(device, "settings", {}, system),
    ...(installerHere(device) ? sectionsFor(device, "installer") : []),
  ];
  const waiting = !system && !installerHere(device);
  const pages = PAGES.map(([key, title, hint, all]) => ({
    key,
    title,
    hint,
    sections: all.filter(
      (k) => shown.includes(k) && !(k === "network" && waiting),
    ),
  })).filter((p) => p.sections.length);
  return { device, pages, ready: !isLoading };
}

export function GateSettingsMenu() {
  const t = useT();
  const { data: devices = [] } = useGetDevicesQuery();
  const [params, setParams] = useSearchParams();
  const gates = devices.filter((d) => hasGateSettings(d));
  const picked = Number(params.get("gate"));
  const id = gates.some((d) => d.id === picked) ? picked : gates[0]?.id;
  const { pages } = useGatePages(id);
  if (!gates.length) return null;
  return (
    <div className="settings-section">
      <h2>{t("Gate settings")}</h2>
      <div className="group">
        <label className="set-row">
          <span>{t("Gate")}</span>
          <select
            value={id}
            onChange={(e) =>
              setParams({ gate: e.target.value }, { replace: true })
            }
          >
            {gates.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="menu">
        {pages.map((p) => (
          <MenuRow
            key={p.key}
            icon={p.key}
            label={t(p.title)}
            hint={t(p.hint)}
            to={`/settings/gate/${id}/${p.key}`}
          />
        ))}
      </div>
    </div>
  );
}

export function GateSettingsPage() {
  const t = useT();
  const params = useParams();
  const id = Number(params.id);
  const { device, pages, ready } = useGatePages(id);
  const page = pages.find((p) => p.key === params.page);
  if (!page) return ready ? <NotFound /> : null;
  return (
    <SubPage
      title={page.title}
      back={`/settings?gate=${id}`}
      gate={device.name}
    >
      <SectionBody device={device} sections={page.sections} />
    </SubPage>
  );
}
