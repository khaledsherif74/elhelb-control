import { Link, useNavigate } from "react-router";
import GateIcon from "../../components/GateIcon";
import { STATUS, eventText } from "./statusLook";
import { useOpenDeviceMutation } from "./devicesApi";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";
import OpenControl from "../../components/OpenControl";

export default function DeviceTile({ device }) {
  const [open, { isLoading, error, reset }] = useOpenDeviceMutation();
  const t = useT();
  const navigate = useNavigate();
  const look = STATUS[device.status] ?? STATUS.unknown;
  const offline = device.status === "offline";

  return (
    <article
      className={`tile${offline ? " tile-off" : ""}`}
      aria-label={device.name}
      onClick={(e) =>
        !e.target.closest('a, button, label, input, [role="alert"]') &&
        navigate(`/devices/${device.id}`)
      }
    >
      <div className="tile-top">
        <div
          className={`status-icon tone-${look.tone}`}
          role="img"
          aria-label={t(look.label)}
        >
          <GateIcon open={look.openIcon} size={30} />
        </div>
        <span className="tile-loc">
          <span
            className={`dot ${offline ? "dot-off" : "dot-on"}`}
            aria-hidden="true"
          />
          <span className="d-only">{device.location?.name}</span>
        </span>
      </div>
      <div className="tile-text">
        <Link to={`/devices/${device.id}`} className="tile-name">
          {device.name}
        </Link>
        <span className={`tile-event tone-text-${look.tone}`}>
          {eventText(device, t)}
        </span>
      </div>
      {error && (
        <p className="error small" role="alert" onClick={reset}>
          {t(errorMessage(error, "Could not open"))}
        </p>
      )}
      <OpenControl
        name={device.name}
        disabled={offline}
        busy={isLoading}
        onOpen={() => open(device.id)}
        tapButton={
          <button
            className={`btn ${offline ? "btn-muted" : "btn-primary"}`}
            disabled={offline || isLoading}
            onClick={() => open(device.id)}
            aria-label={t("Open {name}", { name: device.name })}
          >
            {offline ? t("Offline") : isLoading ? t("Opening…") : t("Open")}
          </button>
        }
      />
    </article>
  );
}
