import { Link } from "react-router";
import { useGetDevicesQuery } from "../devices/devicesApi";
import { useLook } from "../devices/statusLook";
import { errorMessage } from "../../app/api";
import GateIcon from "../../components/GateIcon";
import { useT } from "../../i18n";

function SiteRow({ device, to }) {
  const t = useT();
  const look = useLook(device);
  return (
    <li>
      <Link to={to} className="set-row site-row">
        <span className="alarm-text">
          <span>{device.name}</span>
          <span className="muted small">{device.location?.name}</span>
        </span>
        <span className={`pill tone-text-${look.tone}`}>{t(look.label)}</span>
      </Link>
    </li>
  );
}

// An installer account's home: gates being set up, gates handed over, and a new install.
export default function InstallerHome() {
  const t = useT();
  const { data: devices = [], isLoading, error } = useGetDevicesQuery();
  const mine = devices.filter((d) => d.role === "INSTALLER");
  const setup = mine.filter((d) => !d.handedOver);
  const done = mine.filter((d) => d.handedOver);
  const other = devices.filter((d) => d.role !== "INSTALLER");
  return (
    <section className="stack-lg">
      <div className="page-head">
        <div className="page-title">
          <h1>{t("My sites")}</h1>
          <span className="muted">
            {t("Install gates and hand them to the building management.")}
          </span>
        </div>
        {setup.length > 0 && (
          <Link to="/install" className="btn btn-primary">
            {t("Install a new gate")}
          </Link>
        )}
      </div>
      {isLoading && <p className="muted">{t("Loading…")}</p>}
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      <section className="stack" aria-labelledby="in-setup">
        <h2 id="in-setup">{t("In setup")}</h2>
        {setup.length ? (
          <ul className="group" role="list">
            {setup.map((d) => (
              <SiteRow key={d.id} device={d} to={`/install/${d.id}`} />
            ))}
          </ul>
        ) : (
          !isLoading && (
            <div className="card empty-state">
              <span className="empty-icon" aria-hidden="true">
                <GateIcon size={30} strokeWidth={1.8} />
              </span>
              <h3>{t("No gate is being set up.")}</h3>
              <p className="muted">{t("Start at the site, next to the controller.")}</p>
              <Link to="/install" className="btn btn-primary btn-lg">
                {t("Install a new gate")}
              </Link>
            </div>
          )
        )}
      </section>
      {done.length > 0 && (
        <section className="stack" aria-labelledby="handed-over">
          <h2 id="handed-over">{t("Handed over")}</h2>
          <p className="muted small">
            {t("You keep the gate's settings for servicing; residents, PINs and history are the building's.")}
          </p>
          <ul className="group" role="list">
            {done.map((d) => (
              <SiteRow key={d.id} device={d} to={`/devices/${d.id}`} />
            ))}
          </ul>
        </section>
      )}
      {other.length > 0 && (
        <section className="stack" aria-labelledby="other-gates">
          <h2 id="other-gates">{t("Other gates")}</h2>
          <ul className="group" role="list">
            {other.map((d) => (
              <SiteRow key={d.id} device={d} to={`/devices/${d.id}`} />
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
