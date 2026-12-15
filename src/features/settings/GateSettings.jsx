import { useState } from "react";
import { useGetDevicesQuery } from "../devices/devicesApi";
import { useGetDeviceQuery } from "../gate/gateApi";
import GateSettingsTab from "../gate/GateSettingsTab";
import KeypadSettings from "./KeypadSettings";
import { useT } from "../../i18n";

const ALL = "all";

export default function GateSettings() {
  const t = useT();
  const { data: devices = [] } = useGetDevicesQuery();
  const [picked, setPicked] = useState("");
  const all = picked === ALL;
  const sourceId = all
    ? (devices.find((d) => d.online) ?? devices[0])?.id
    : Number(picked) || devices[0]?.id;
  const { data: device } = useGetDeviceQuery(sourceId, { skip: !sourceId });
  if (!devices.length) return null;

  return (
    <section className="settings-section" aria-label={t("Gate settings")}>
      <h2>{t("Gate")}</h2>
      <div className="group">
        <label className="set-row">
          <span>{t("Apply to")}</span>
          <select
            value={all ? ALL : sourceId}
            onChange={(e) => setPicked(e.target.value)}
          >
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
            {devices.length > 1 && (
              <option value={ALL}>
                {t("All gates ({n})", { n: devices.length })}
              </option>
            )}
          </select>
        </label>
      </div>
      {all && device && (
        <p className="group-foot">
          {t(
            "Showing {name}'s settings. Only what you change is copied to every gate.",
            { name: device.name },
          )}
        </p>
      )}
      {device && !all && (
        <GateSettingsTab key={`d${device.id}`} device={device} />
      )}
      {device &&
        (device.online ? (
          <KeypadSettings
            key={`k${device.id}${all}`}
            device={device}
            targets={all ? devices : [device]}
          />
        ) : (
          <p className="muted">
            {t(
              "This gate is offline. Its keypad and alarm settings show when it is back.",
            )}
          </p>
        ))}
    </section>
  );
}
