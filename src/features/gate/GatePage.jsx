import { useState } from "react";
import { Link, useParams } from "react-router";
import { useGetDeviceQuery } from "./gateApi";
import { errorMessage } from "../../app/api";
import StatusCard, { GateHeader, GateWarnings } from "./StatusCard";
import GuestPins from "./GuestPins";
import Residents from "./Residents";
import HistoryTab from "./HistoryTab";
import PeopleTab from "./PeopleTab";
import { useT } from "../../i18n";

export default function GatePage() {
  const id = Number(useParams().id);
  const { data: device, error, isLoading } = useGetDeviceQuery(id);
  const [tab, setTab] = useState("History");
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

  if (device.role === "MEMBER")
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
  const TABS = [
    "History",
    "Family & users",
    ...(device.gateId ? ["People"] : []),
  ];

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
                aria-selected={tab === name}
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
            aria-labelledby={`tab-${TABS.indexOf(tab)}`}
            className="stack"
          >
            {tab === "Family & users" && (
              <>
                <GuestPins device={device} />
                <Residents device={device} />
              </>
            )}
            {tab === "History" && <HistoryTab device={device} />}
            {tab === "People" && <PeopleTab device={device} />}
          </div>
        </div>
      </div>
    </section>
  );
}
