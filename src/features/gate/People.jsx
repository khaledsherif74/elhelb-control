import { useMemo, useState } from "react";
import {
  useBlockPersonMutation,
  useDeletePersonMutation,
  useGetPeopleQuery,
  useLazyGetOwnPinsQuery,
  useLinkPersonMutation,
  useNewPersonPasswordMutation,
  useRemoveCredentialMutation,
  useSetCredentialPausedMutation,
  useSetFlatOwnerMutation,
} from "./gateApi";
import { errorMessage } from "../../app/api";
import PersonDialog, {
  addKinds,
  kindOf,
  KIND,
  mayAddFamily,
} from "./PersonDialog";
import Dialog from "../../components/Dialog";
import PinDialog from "./PinDialog";
import CardDialog from "./CardDialog";
import { useT } from "../../i18n";
import { confirmAction } from "../../components/AskHost";
import { scopeOf, canDo, isManager } from "./can";

const credLabel = (c, t) =>
  t(
    c.type === "pin" ? (c.duress ? "PIN {v} (duress)" : "PIN {v}") : "Card {v}",
    { v: c.value },
  ) + (c.label ? ` · ${c.label}` : "");

function Credential({ deviceId, c, may }) {
  const [setPaused, pauseState] = useSetCredentialPausedMutation();
  const [remove, removeState] = useRemoveCredentialMutation();
  const t = useT();
  const label = credLabel(c, t);

  return (
    <span className={`cred${c.paused ? " cred-paused" : ""}`}>
      {label}
      {c.short && <span className="cred-warn">{t("too short")}</span>}
      {c.paused && <span className="sr-only"> {t("(paused)")}</span>}
      {may && (
        <>
          <button
            className="icon-btn"
            aria-label={t(c.paused ? "Resume {label}" : "Pause {label}", {
              label,
            })}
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
        </>
      )}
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

const dayMonth = (iso) =>
  new Date(iso).toLocaleDateString(
    document.documentElement.lang === "ar" ? "ar-EG" : "en-GB",
    { day: "numeric", month: "short" },
  );

function RoleBadge({ p }) {
  const t = useT();
  if (kindOf(p) !== "renter")
    return <span className="pill pill-gate">{t(KIND[kindOf(p)])}</span>;
  return new Date(p.endsAt) < new Date() ? (
    <span className="pill pill-danger">{t("Rent ended")}</span>
  ) : (
    <span className="pill pill-warn">
      {t("Renter until {date}", { date: dayMonth(p.endsAt) })}
    </span>
  );
}

function PersonCard({ device, p, kids = [], me, onDialog }) {
  const t = useT();
  const [block, blockState] = useBlockPersonMutation();
  const [remove, removeState] = useDeletePersonMutation();
  const [link, linkState] = useLinkPersonMutation();
  const [renew, renewState] = useNewPersonPasswordMutation();
  const [asking, setAsking] = useState(false);
  const args = { deviceId: device.id, key: p.key };
  const error =
    blockState.error ||
    removeState.error ||
    linkState.error ||
    renewState.error;
  const all = (perm) => scopeOf(device, perm) === "all";
  const manager = isManager(device);
  const renterOf =
    !!p.endsAt &&
    (all("extendRenter") ||
      (scopeOf(device, "extendRenter") === "own" &&
        String(p.flat) === String(device.flat)));
  const mine = !!p.familyOf && p.familyOf === me && canDo(device, "addFamily");
  // A renter's family always has the renter's end date: nothing to edit there.
  const canEdit =
    !p.you &&
    (manager || all("editResidents") || (renterOf && !p.family) || mine);
  const canBlock =
    !p.you && all("blockResidents") && (p.role === "MEMBER" || manager);
  const canDelete =
    !p.you &&
    (!p.memberId || manager || renterOf || mine) &&
    (!p.residentId || all("deleteResidents") || renterOf || mine);
  const { codeMax } = device.limits ?? {};
  const full =
    scopeOf(device, "credentials") === "own" && p.credentials.length >= codeMax;
  const keypad = (kind) => onDialog(p.residentId ? kind : "edit", p);

  const askLink = async () =>
    (await confirmAction(
      t(
        "Merge {name} with {other} ({email})? Block, Delete and the rent end date will then cover both.",
        { name: p.name, other: p.maybe.name, email: p.maybe.email },
      ),
      { confirmLabel: t("Merge") },
    )) && link({ ...args, with: p.maybe.key });
  const askDelete = async () =>
    kids.length
      ? setAsking(true)
      : (await confirmAction(
          t(
            "Delete {name}? Their app access, PINs and cards for {gate} stop working.",
            { name: p.name, gate: device.name },
          ),
          { danger: true, confirmLabel: t("Delete") },
        )) && remove(args);

  const deleteWith = (family) => {
    setAsking(false);
    remove({ ...args, family });
  };
  const newPassword = () =>
    renew(args)
      .unwrap()
      .then(
        (r) => onDialog("password", { ...p, ...r }),
        () => {},
      );

  return (
    <article
      className={`card person${p.blocked ? " resident-blocked" : ""}`}
      aria-label={
        p.flat
          ? t("Flat {flat}, {name}", { flat: p.flat, name: p.name })
          : p.name
      }
    >
      <div>
        <div className="resident-head">
          <span className="resident-name">
            {p.you ? t("{name} (you)", { name: p.name }) : p.name}
          </span>
          <RoleBadge p={p} />
          {p.blocked && !(p.endsAt && new Date(p.endsAt) < new Date()) && (
            <span className="pill pill-danger">{t("Blocked")}</span>
          )}
        </div>
        <span className="muted small">
          {[
            p.flat && t("Flat {flat}", { flat: p.flat }),
            p.email ?? (p.app ? null : t("No app, keypad only")),
            p.pending && t("Has not signed in yet"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      {p.credentials.length > 0 && (
        <div className="creds">
          {p.credentials.map((c) => (
            <Credential
              key={c.id}
              deviceId={device.id}
              c={c}
              may={canDo(device, "credentials")}
            />
          ))}
        </div>
      )}
      {device.rules?.features?.ownPins &&
        canDo(device, "seePinDigits") &&
        !device.adminView &&
        device.flat &&
        String(p.flat) === String(device.flat) &&
        p.credentials.some((c) => c.type === "pin") && (
          <OwnPins device={device} r={{ id: p.residentId }} />
        )}

      {p.maybe && (
        <div className="maybe">
          <span className="small">
            {t("Same person as {name} ({email})?", {
              name: p.maybe.name,
              email: p.maybe.email,
            })}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-soft"
            disabled={linkState.isLoading}
            onClick={askLink}
          >
            {t("Merge")}
          </button>
        </div>
      )}
      {error && (
        <p className="error small" role="alert">
          {t(errorMessage(error))}
        </p>
      )}

      <div className="person-actions">
        {canDo(device, "credentials") && full && (
          <span className="muted small">
            {t(
              "{n} of {max} PINs and cards. The building manager sets this limit.",
              {
                n: p.credentials.length,
                max: codeMax,
              },
            )}
          </span>
        )}
        {canDo(device, "credentials") && !full && (p.residentId || canEdit) && (
          <>
            <button
              className="btn btn-sm btn-outline primary-text"
              onClick={() => keypad("pin")}
            >
              {t("+ PIN")}
            </button>
            <button
              className="btn btn-sm btn-outline primary-text"
              onClick={() => keypad("card")}
            >
              {t("+ Card")}
            </button>
          </>
        )}
        {mayAddFamily(device, p) && (
          <button
            className="btn btn-sm btn-outline primary-text"
            aria-label={t("Add family of {name}", { name: p.name })}
            onClick={() => onDialog("family", p)}
          >
            {t("+ Family")}
          </button>
        )}
        {canEdit && (
          <button
            className="btn btn-sm btn-outline"
            onClick={() => onDialog("edit", p)}
          >
            {t("Edit")}
          </button>
        )}
        {canBlock && (
          <button
            className="btn btn-sm btn-outline"
            disabled={blockState.isLoading}
            onClick={() => block({ ...args, blocked: !p.blocked })}
          >
            {p.blocked ? t("Unblock") : t("Block")}
          </button>
        )}
        {p.pending && canEdit && (
          <button
            className="btn btn-sm btn-outline"
            disabled={renewState.isLoading}
            onClick={newPassword}
          >
            {t("New password")}
          </button>
        )}
        {canDelete && (
          <button
            className="btn btn-sm btn-danger-outline"
            disabled={removeState.isLoading}
            onClick={askDelete}
          >
            {t("Delete")}
          </button>
        )}
      </div>
      {kids.length > 0 && (
        <div className="family">
          {kids.map((k) => (
            <PersonCard
              key={k.key}
              device={device}
              p={k}
              me={me}
              onDialog={onDialog}
            />
          ))}
          {device.limits && mayAddFamily(device, p) && (
            <span className="muted small family-count">
              {t("{n} of {max}", {
                n: kids.length,
                max: device.limits.familyMax,
              })}
            </span>
          )}
        </div>
      )}

      <Dialog
        open={asking}
        title={t("Delete {name}?", { name: p.name })}
        onClose={() => setAsking(false)}
      >
        <div className="stack">
          <p>
            {t(
              "{name} has {n} family members here. Delete them too, or keep them without an owner?",
              { name: p.name, n: kids.length },
            )}
          </p>
          <button
            className="btn btn-danger"
            onClick={() => deleteWith("delete")}
          >
            {t("Delete the family too")}
          </button>
          <button
            className="btn btn-outline"
            onClick={() => deleteWith("keep")}
          >
            {t("Keep the family")}
          </button>
          <button className="btn btn-outline" onClick={() => setAsking(false)}>
            {t("Cancel")}
          </button>
        </div>
      </Dialog>
    </article>
  );
}

function OwnerQuestions({ device, people }) {
  const t = useT();
  const [choose, { isLoading, error }] = useSetFlatOwnerMutation();
  if (!device.gateId || !isManager(device)) return null;
  const flats = new Map();
  for (const p of people)
    if (p.flat && kindOf(p) === "resident" && !p.maybe)
      flats.set(p.flat, [...(flats.get(p.flat) ?? []), p]);
  const open = [...flats].filter(([, list]) => list.length > 1);
  if (!open.length) return null;
  return (
    <>
      {open.map(([flat, list]) => (
        <div key={flat} className="card person">
          <span className="strong">{t("Who owns flat {flat}?", { flat })}</span>
          <span className="muted small">
            {t("The others become their family.")}
          </span>
          <div className="person-actions">
            {list.map((p) => (
              <button
                key={p.key}
                className="btn btn-sm btn-soft"
                disabled={isLoading}
                onClick={() => choose({ deviceId: device.id, key: p.key })}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      ))}
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
    </>
  );
}

function PasswordOnce({ p, onDone }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <div className="group once">
        <span className="muted small">{t("One-time password")}</span>
        <span className="pin-badge">{p.password}</span>
        <button
          type="button"
          className="btn btn-sm btn-soft"
          onClick={() =>
            navigator.clipboard?.writeText(p.password).then(
              () => setCopied(true),
              () => {},
            )
          }
        >
          {t(copied ? "Copied" : "Copy")}
        </button>
      </div>
      <p className="muted small">
        {t("Shown only once. {name} chooses a new password at first login.", {
          name: p.name,
        })}
      </p>
      <button type="button" className="btn btn-primary" onClick={onDone}>
        {t("Done")}
      </button>
    </div>
  );
}

export default function People({ device }) {
  const t = useT();
  const { data, isLoading, error } = useGetPeopleQuery(device.id);
  const people = data?.people;
  const [q, setQ] = useState("");
  const [dialog, setDialog] = useState(null);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = people ?? [];
    const match = (p) =>
      !n ||
      [p.name, p.flat, p.email, p.phone].some((v) =>
        (v ?? "").toLowerCase().includes(n),
      ) ||
      // 010… also finds +2010….
      (/^0\d+$/.test(n) && !!p.phone?.includes(n.slice(1)));
    return list
      .filter((p) => !list.some((x) => x.key === p.familyOf))
      .map((p) => ({ p, kids: list.filter((x) => x.familyOf === p.key) }))
      .filter(({ p, kids }) => match(p) || kids.some(match));
  }, [people, q]);
  const me = people?.find((p) => p.you)?.key;

  const onDialog = (kind, p = null) => setDialog({ kind, p });
  const next = (then, p) =>
    p.password
      ? setDialog({ kind: "password", p, then })
      : then && (then === "family" || p.residentId) && onDialog(then, p);
  const close = () => setDialog(null);
  const resident = dialog?.p && {
    id: dialog.p.residentId,
    name: dialog.p.name,
  };

  return (
    <section className="stack" aria-labelledby="people-title">
      <h2 id="people-title">{t("People")}</h2>
      <div className="people-head">
        <input
          type="search"
          className="text-input"
          aria-label={t("Search people")}
          placeholder={t("Name, flat, email")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {addKinds(device).length > 0 && (
          <button className="btn btn-primary" onClick={() => onDialog("add")}>
            {t("Add person")}
          </button>
        )}
      </div>

      {isLoading && (
        <p className="muted" role="status">
          {t("Loading…")}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      {data?.offline && (
        <p className="muted" role="status">
          {t(
            "The gate did not answer. Only people with the app are listed until it is back.",
          )}
        </p>
      )}
      {people?.length === 0 && !data.offline && (
        <p className="muted">{t("No people yet.")}</p>
      )}
      {people?.length > 0 && shown.length === 0 && (
        <p className="muted">{t("No people match.")}</p>
      )}
      {people && <OwnerQuestions device={device} people={people} />}
      {shown.map(({ p, kids }) => (
        <PersonCard
          key={p.key}
          device={device}
          p={p}
          kids={kids}
          me={me}
          onDialog={onDialog}
        />
      ))}

      <PersonDialog
        device={device}
        open={["add", "edit", "family"].includes(dialog?.kind)}
        person={dialog?.kind === "family" ? null : dialog?.p}
        parent={dialog?.kind === "family" ? dialog.p : null}
        people={people}
        onClose={close}
        onSaved={next}
      />
      <Dialog
        open={dialog?.kind === "password"}
        title={
          dialog?.p?.added
            ? t("{name} is added", { name: dialog.p.name })
            : t("New password")
        }
        onClose={() => {
          close();
          if (dialog.then) next(dialog.then, { ...dialog.p, password: null });
        }}
      >
        {dialog?.p?.password && (
          <PasswordOnce
            p={dialog.p}
            onDone={() => {
              close();
              if (dialog.then)
                next(dialog.then, { ...dialog.p, password: null });
            }}
          />
        )}
      </Dialog>
      <PinDialog
        device={device}
        open={dialog?.kind === "pin"}
        resident={resident}
        onClose={close}
      />
      <CardDialog
        device={device}
        open={dialog?.kind === "card"}
        resident={resident}
        onClose={close}
      />
    </section>
  );
}
