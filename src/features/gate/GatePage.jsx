import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { useGetDeviceQuery, useGetLiveQuery } from "./gateApi";
import { errorMessage } from "../../app/api";
import StatusCard, { GateHeader, GateWarnings } from "./StatusCard";
import GuestPins from "./GuestPins";
import People from "./People";
import HistoryTab from "./HistoryTab";
import { canDo } from "./can";
import { bleView, canUseBle, useBleSession } from "./useBleSession";
import { savedPass } from "./bleOpen";
import { pickRoute, routePref, ROUTE_NAME, useOnline } from "./route";
import { useT } from "../../i18n";

export default function GatePage() {
  const id = Number(useParams().id);
  const { data: device, error, isLoading } = useGetDeviceQuery(id);
  const [tab, setTab] = useState(null);
  const ble = useBleSession(id);
  const online = useOnline();
  const [pref] = useState(routePref);
  const live = useGetLiveQuery(id, {
    skip: !device || pref === "bluetooth",
    refetchOnMountOrArgChange: true,
    pollingInterval: device?.lan ? 5000 : 0,
  });
  const unreachable =
    live.isError && !live.isFetching && device?.status === "unknown";
  const down = !online || unreachable || device?.status === "offline";
  const { route, missing } = device
    ? pickRoute(device, { ble, down, pref })
    : {};
  const t = useT();

  const bleHere = !!device && canUseBle(device);
  const wantsBle = route === "bluetooth" && bleHere;
  useEffect(() => {
    if (!wantsBle) return;
    ble.tryConnect();
    const back = () => !document.hidden && ble.tryConnect();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsBle, id]);
  const mayFallBack = bleHere && (pref === "auto" || pref === "bluetooth");
  useEffect(() => {
    if (mayFallBack && online && !savedPass(id)) ble.prepare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mayFallBack, online, id]);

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

  const shown = ble.status
    ? bleView(device, ble.status)
    : missing
      ? {
          ...device,
          status: "offline",
          online: false,
          linkError: t(
            "{name} is not available for this gate. Change the connection in Settings › General.",
            { name: t(ROUTE_NAME[route]) },
          ),
        }
      : unreachable
        ? {
            ...device,
            status: "offline",
            online: false,
            linkError: errorMessage(live.error),
          }
        : device;
  const appUsers =
    !!device.gateId &&
    canDo(device, "inviteResidents", "createRenter", "extendRenter");
  const TABS = [
    ...(canDo(device, "activityLog") ? ["History"] : []),
    ...(appUsers ||
    canDo(device, "guestPins", "editResidents", "addFamily", "credentials")
      ? ["Family & users"]
      : []),
  ];
  const active = TABS.includes(tab) ? tab : TABS[0];

  if (!TABS.length)
    return (
      <section className="stack">
        <GateHeader device={shown} route={route} />
        <div className="gate-layout">
          <aside className="gate-side">
            <StatusCard
              device={shown}
              ble={ble}
              route={missing ? "cloud" : route}
              auto={pref === "auto"}
            />
          </aside>
        </div>
      </section>
    );

  return (
    <section className="stack">
      <GateHeader device={shown} route={route} />
      <GateWarnings device={device} />
      <div className="gate-layout">
        <aside className="gate-side">
          <StatusCard
            device={shown}
            ble={ble}
            route={missing ? "cloud" : route}
            auto={pref === "auto"}
          />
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
                {(appUsers ||
                  canDo(
                    device,
                    "editResidents",
                    "addFamily",
                    "credentials",
                  )) && <People device={device} />}
              </>
            )}
            {active === "History" && (
              <HistoryTab device={device} ble={ble} route={route} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
