import { useState } from "react";
import { useParams } from "react-router";
import { useGetDeviceQuery } from "./gateApi";
import { errorMessage } from "../../app/api";
import StatusCard, { GateHeader, GateWarnings } from "./StatusCard";
import GuestPins from "./GuestPins";
import Residents from "./Residents";
import HistoryTab from "./HistoryTab";
import PeopleTab from "./PeopleTab";
import { canDo } from "./can";
import { useT } from "../../i18n";

export default function GatePage() {
  const id = Number(useParams().id);
  const { data: device, error, isLoading } = useGetDeviceQuery(id);
  const [tab, setTab] = useState(null);
  const t = useT();

  if (isLoading)
    return (
      <p className="muted" role="status">
        {t("Loading…")}
      </p>
    );
  if (error)
    return (
      <p className="error" role="alert">
        {t(errorMessage(error))}
      </p>
    );

  const TABS = [
    ...(canDo(device, "activityLog") ? ["History"] : []),
    ...(canDo(device, "guestPins", "editResidents", "addFamily", "credentials")
      ? ["Family & users"]
      : []),
    ...(device.gateId &&
    canDo(device, "inviteResidents", "createRenter", "extendRenter")
      ? ["People"]
      : []),
  ];
  const active = TABS.includes(tab) ? tab : TABS[0];

  if (!TABS.length)
    return (
      <section className="stack">
        <GateHeader device={device} />
        <div className="gate-layout">
          <aside className="gate-side">
            <StatusCard device={device} />
          </aside>
        </div>
      </section>
    );

  return (
    <section className="stack">
      <GateHeader device={device} />
      <GateWarnings device={device} />
      <div className="gate-layout">
        <aside className="gate-side">
          <StatusCard device={device} />
        </aside>
        <div className="gate-main">
          <div role="tablist" className="tabs">
            {TABS.map((name) => (
              <button
                key={name}
                role="tab"
                id={`tab-${TABS.indexOf(name)}`}
                aria-selected={active === name}
                aria-controls="tabpanel"
                onClick={() => setTab(name)}
              >
                {t(name)}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id="tabpanel"
            aria-labelledby={`tab-${TABS.indexOf(active)}`}
            className="stack"
          >
            {active === "Family & users" && (
              <>
                {canDo(device, "guestPins") && <GuestPins device={device} />}
                {canDo(device, "editResidents", "addFamily", "credentials") && (
                  <Residents device={device} />
                )}
              </>
            )}
            {active === "History" && <HistoryTab device={device} />}
            {active === "People" && <PeopleTab device={device} />}
          </div>
        </div>
      </div>
    </section>
  );
}
