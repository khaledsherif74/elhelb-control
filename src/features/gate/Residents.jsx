import { useMemo, useState } from "react";
import {
  useDeleteResidentMutation,
  useGetResidentsQuery,
  useLazyGetOwnPinsQuery,
  useRemoveCredentialMutation,
  useSetCredentialPausedMutation,
  useSetResidentBlockedMutation,
} from "./gateApi";
import { errorMessage } from "../../app/api";
import ResidentDialog from "./ResidentDialog";
import PinDialog from "./PinDialog";
import CardDialog from "./CardDialog";
import { useT } from "../../i18n";
import { confirmAction } from "../../components/AskHost";
import { scopeOf, canDo } from "./can";

const credLabel = (c, t) =>
  t(
    c.type === "pin" ? (c.duress ? "PIN {v} (duress)" : "PIN {v}") : "Card {v}",
    { v: c.value },
  );

function Credential({ deviceId, c }) {
  const [setPaused, pauseState] = useSetCredentialPausedMutation();
  const [remove, removeState] = useRemoveCredentialMutation();
  const t = useT();
  const label = credLabel(c, t);

  return (
    <span className={`cred${c.paused ? " cred-paused" : ""}`}>
      {label}
      {c.short && <span className="cred-warn">{t("too short")}</span>}
      {c.paused && <span className="sr-only"> {t("(paused)")}</span>}
      <button
        className="icon-btn"
        aria-label={t(c.paused ? "Resume {label}" : "Pause {label}", { label })}
        disabled={pauseState.isLoading}
        onClick={() =>
          setPaused({ deviceId, credentialId: c.id, paused: !c.paused })
        }
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d={c.paused ? "M7 5l12 7-12 7z" : "M9 5v14M15 5v14"} />
        </svg>
      </button>
      <button
        className="icon-btn"
        aria-label={t("Remove {label}", { label })}
        disabled={removeState.isLoading}
        onClick={async () =>
          (await confirmAction(
            t("Remove {label}? It stops working on the keypad.", { label }),
            { danger: true, confirmLabel: t("Remove") },
          )) && remove({ deviceId, credentialId: c.id })
        }
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </span>
  );
}

function OwnPins({ device, r }) {
  const t = useT();
  const [load, { isFetching, error }] = useLazyGetOwnPinsQuery();
  const [pins, setPins] = useState(null);
  const show = () =>
    load({ deviceId: device.id, residentId: r.id })
      .unwrap()
      .then(setPins, () => {});
  return (
    <span className="muted small">
      {pins && (
        <strong>{pins.map((p) => p.value).join(" · ") || t("No PIN")} </strong>
      )}
      <button
        type="button"
        className="btn btn-sm btn-outline"
        disabled={isFetching}
        onClick={() => (pins ? setPins(null) : show())}
      >
        {isFetching
          ? t("Loading…")
          : t(pins ? "Hide PIN digits" : "Show PIN digits")}
      </button>
      {error && (
        <span className="error" role="alert">
          {" "}
          {t(errorMessage(error))}
        </span>
      )}
    </span>
  );
}

function ResidentCard({ device, r, onDialog }) {
  const [setBlocked, blockState] = useSetResidentBlockedMutation();
  const [remove, removeState] = useDeleteResidentMutation();
  const args = { deviceId: device.id, residentId: r.id };
  const error = blockState.error || removeState.error;
  const t = useT();

  const may = (perm) => scopeOf(device, perm) === "all";

  return (
    <article
      className={`card resident${r.blocked ? " resident-blocked" : ""}`}
      aria-label={t("Flat {flat}, {name}", { flat: r.flat, name: r.name })}
    >
      <span className="flat-badge">{r.flat}</span>
      <div className="resident-body">
        <div className="resident-head">
          <span className="resident-name">{r.name}</span>
          <span className="muted small">{r.phone || t("No phone")}</span>
          {r.blocked && (
            <span className="pill pill-danger">{t("Blocked")}</span>
          )}
        </div>

        {r.credentials.length > 0 ? (
          <div className="creds">
            {r.credentials.map((c) => (
              <Credential key={c.id} deviceId={device.id} c={c} />
            ))}
          </div>
        ) : (
          <span className="muted small">{t("No PIN or card yet")}</span>
        )}
        {device.rules?.features?.ownPins &&
          canDo(device, "seePinDigits") &&
          !device.adminView &&
          device.flat &&
          String(r.flat) === String(device.flat) &&
          r.credentials.some((c) => c.type === "pin") && (
            <OwnPins device={device} r={r} />
          )}

        {error && (
          <p className="error small" role="alert">
            {t(errorMessage(error))}
          </p>
        )}
      </div>

      <div className="row-actions wrap">
        {canDo(device, "credentials") && (
          <>
            <button
              className="btn btn-sm btn-outline primary-text"
              onClick={() => onDialog("pin", r)}
            >
              {t("+ PIN")}
            </button>
            <button
              className="btn btn-sm btn-outline primary-text"
              onClick={() => onDialog("card", r)}
            >
              {t("+ Card")}
            </button>
          </>
        )}

        {may("editResidents") && (
          <button
            className="btn btn-sm btn-outline"
            onClick={() => onDialog("edit", r)}
          >
            {t("Edit")}
          </button>
        )}

        {may("blockResidents") && (
          <button
            className="btn btn-sm btn-outline"
            disabled={blockState.isLoading}
            onClick={() => setBlocked({ ...args, blocked: !r.blocked })}
          >
            {r.blocked ? t("Unblock") : t("Block")}
          </button>
        )}

        {may("deleteResidents") && (
          <button
            className="btn btn-sm btn-danger-outline"
            disabled={removeState.isLoading}
            onClick={async () =>
              (await confirmAction(
                t("Delete {name} (flat {flat}) and all their PINs and cards?", {
                  name: r.name,
                  flat: r.flat,
                }),
                { danger: true, confirmLabel: t("Delete") },
              )) && remove(args)
            }
          >
            {t("Delete")}
          </button>
        )}
      </div>
    </article>
  );
}

export default function Residents({ device }) {
  const {
    data: residents = [],
    isLoading,
    error,
  } = useGetResidentsQuery(device.id);

  const [q, setQ] = useState("");
  const [dialog, setDialog] = useState(null);
  const t = useT();

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return residents.filter(
      (r) =>
        !n ||
        [r.name, r.flat, r.phone ?? ""].some((v) =>
          v.toLowerCase().includes(n),
        ),
    );
  }, [residents, q]);

  const onDialog = (kind, resident = null) => setDialog({ kind, resident });
  const close = () => setDialog(null);

  return (
    <section className="stack" aria-labelledby="res-title">
      <div className="section-head wrap">
        <h2 id="res-title" className="grow">
          {t("Residents")}
        </h2>

        <label className="search search-sm">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            aria-label={t("Search residents")}
            placeholder={t("Name, flat or phone")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>

        {canDo(device, "addFamily", "inviteResidents") && (
          <button
            className="btn btn-sm btn-primary"
            onClick={() => onDialog("add")}
          >
            {t("+ Add resident")}
          </button>
        )}
      </div>

      {isLoading && <p className="muted">{t("Loading…")}</p>}

      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}

      {!isLoading && !error && residents.length === 0 && (
        <p className="muted">{t("No residents yet.")}</p>
      )}

      {residents.length > 0 && shown.length === 0 && (
        <p className="muted">{t("No residents match.")}</p>
      )}

      {shown.map((r) => (
        <ResidentCard key={r.id} device={device} r={r} onDialog={onDialog} />
      ))}

      <ResidentDialog
        device={device}
        open={dialog?.kind === "add" || dialog?.kind === "edit"}
        resident={dialog?.kind === "edit" ? dialog.resident : null}
        onClose={close}
      />

      <PinDialog
        device={device}
        open={dialog?.kind === "pin"}
        resident={dialog?.resident}
        onClose={close}
      />

      <CardDialog
        device={device}
        open={dialog?.kind === "card"}
        resident={dialog?.resident}
        onClose={close}
      />
    </section>
  );
}
