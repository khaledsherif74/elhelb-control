import { useEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { useAddPersonMutation, useEditPersonMutation } from "./gateApi";
import { errorMessage } from "../../app/api";
import { canDo, isManager, scopeOf } from "./can";
import { useT } from "../../i18n";
import PhoneField from "./PhoneField";
import { phoneFits } from "./phoneNumber";

export const flatProps = (device, t) =>
  device?.rules?.features?.flatDigits
    ? {
        maxLength: 4,
        pattern: "[0-9]{1,4}",
        inputMode: "numeric",
        title: t("1-4 digits"),
      }
    : {
        maxLength: 10,
        pattern: "[0-9A-Za-z\\-]+",
        title: t("Letters, digits or -"),
      };

export const KIND = {
  resident: "Resident",
  renter: "Renter",
  family: "Family",
  guard: "Guard",
  mgmt: "Building manager",
  installer: "Installer",
};
const ROLE = {
  resident: "MEMBER",
  renter: "MEMBER",
  family: "MEMBER",
  guard: "GUARD",
  mgmt: "OWNER",
  installer: "INSTALLER",
};
export const kindOf = (p) =>
  p.role === "MEMBER"
    ? p.family
      ? "family"
      : p.endsAt
        ? "renter"
        : "resident"
    : Object.keys(ROLE).find((k) => ROLE[k] === p.role);

export const isHead = (p) =>
  !!p.flat && !p.family && ["MEMBER", "OWNER"].includes(p.role);
export const mayAddFamily = (device, p) =>
  !!device.gateId &&
  isHead(p) &&
  (scopeOf(device, "addFamily") === "all" ||
    (scopeOf(device, "addFamily") === "own" && p.you));

const managerKinds = (device) =>
  device.gateId && isManager(device)
    ? ["guard", "mgmt", ...(device.role === "INSTALLER" ? ["installer"] : [])]
    : [];
export const addKinds = (device) => [
  ...(["inviteResidents", "addFamily"].some((p) => scopeOf(device, p) === "all")
    ? ["resident"]
    : []),
  ...(device.gateId && canDo(device, "createRenter") ? ["renter"] : []),
  ...managerKinds(device),
];

const day = (iso) => (iso ? iso.slice(0, 10) : "");
const toIso = (d) => new Date(`${d}T23:59:59`).toISOString();

export default function PersonDialog({
  device,
  open,
  person,
  parent,
  people = [],
  onClose,
  onSaved,
}) {
  const t = useT();
  const [add, addState] = useAddPersonMutation();
  const [edit, editState] = useEditPersonMutation();
  const state = person ? editState : addState;
  const [f, setF] = useState({});
  const [problem, setProblem] = useState(null);
  const [owner, setOwner] = useState(null);
  const form = useRef(null);
  const manager = isManager(device);
  const heads = people.filter((p) => isHead(p) && p.key !== person?.key);
  const kinds = parent
    ? ["family"]
    : !person
      ? addKinds(device)
      : manager && device.gateId
        ? [
            "resident",
            "renter",
            ...(heads.length || person.family ? ["family"] : []),
            ...managerKinds(device),
          ]
        : [kindOf(person)];

  useEffect(() => {
    if (!open) return;
    setProblem(null);
    setOwner(null);
    setF({
      kind: person ? kindOf(person) : kinds[0],
      name: person?.name ?? "",
      flat: person?.flat ?? "",
      endsOn: day(person?.endsAt),
      email: person?.email ?? "",
      phone: person?.phone ?? "",
      familyOf: parent?.key ?? person?.familyOf ?? "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, person, parent]);

  if (!f.kind) return null;
  const set = (k) => (e) => {
    setProblem(null);
    setF({ ...f, [k]: e.target.value });
  };
  const isFamily = f.kind === "family";
  const home = f.kind === "resident" || f.kind === "renter";
  const mine =
    !!person?.family &&
    people.some((p) => p.you && p.key === person.familyOf) &&
    scopeOf(device, "addFamily") !== "none";
  const ownFlatOnly =
    !person &&
    scopeOf(device, "inviteResidents") !== "all" &&
    scopeOf(device, "addFamily") !== "all" &&
    !isFamily &&
    !(f.kind === "renter" && scopeOf(device, "createRenter") === "all");
  const familyOf = isFamily
    ? (parent ?? people.find((p) => p.key === f.familyOf))
    : null;
  const flat = isFamily
    ? (familyOf?.flat ?? person?.flat ?? "")
    : ownFlatOnly
      ? (device.flat ?? "")
      : (f.flat ?? "").trim();
  const locked =
    !!person && scopeOf(device, "editResidents") !== "all" && !mine;
  const emailShown =
    !!device.gateId &&
    (person?.app ||
      f.kind !== "resident" ||
      isFamily ||
      scopeOf(device, "inviteResidents") === "all");

  const close = () => {
    addState.reset();
    editState.reset();
    onClose();
  };
  const submit = (e) => {
    e.preventDefault();
    return save(null);
  };
  const save = async (then, head = null) => {
    if (then && !flat)
      return setProblem("A PIN or card needs a flat. Type the flat first.");
    if (f.phone !== (person?.phone ?? "") && !phoneFits(f.phone))
      return setProblem("This phone number doesn't fit its country. Check the country and the digits");
    const all = {
      role: ROLE[f.kind],
      name: f.name.trim(),
      ...(!head && !isFamily && { flat }),
      endsAt: f.kind === "renter" ? f.endsOn : "",
      email: emailShown ? f.email.trim() : "",
      phone: f.phone.trim(),
    };
    const newHead = head?.key ?? (isFamily ? f.familyOf : "");
    const old = person && {
      ...person,
      endsAt: day(person.endsAt),
    };
    const body = Object.fromEntries(
      Object.entries(all)
        .filter(([k, v]) => (person ? v !== (old[k] ?? "") : v !== ""))
        .map(([k, v]) => [
          k,
          k === "endsAt" ? (v ? toIso(v) : null) : k === "flat" ? v || null : v,
        ]),
    );
    if (person ? newHead !== (person.familyOf ?? "") : newHead)
      body.familyOf = newHead || null;
    if (body.familyOf) delete body.endsAt;
    if (isFamily) delete body.endsAt;
    if (person && !Object.keys(body).length && !then) return close();
    try {
      const saved = person
        ? await edit({ deviceId: device.id, key: person.key, ...body }).unwrap()
        : await add({ deviceId: device.id, ...body }).unwrap();
      close();
      onSaved(then, {
        ...saved,
        added: !person,
        name: all.name,
        email: all.email,
        flat: head?.flat ?? flat,
      });
    } catch (err) {
      const has = err?.data?.error?.details?.owner;
      if (has) setOwner({ ...has, then });
    }
  };
  const saveThen = (kind) => {
    if (form.current.reportValidity()) save(kind);
  };

  const addsCodes = canDo(device, "credentials") && !person?.residentId;
  const familyButton =
    !person && home && mayAddFamily(device, { role: "MEMBER", flat: "?" });

  if (owner)
    return (
      <Dialog
        open={open}
        title={t("Flat {flat} already has an owner", { flat: owner.flat })}
        onClose={close}
      >
        <div className="stack">
          <div className="group owner-card">
            <div className="set-row">
              <span className="alarm-text">
                <span className="strong">{owner.name}</span>
                <span className="muted small">
                  {t("Resident")} · {t("Flat {flat}", { flat: owner.flat })}
                </span>
              </span>
            </div>
          </div>
          <p>
            {t(
              "Is {name} one of {owner}'s family, or is the flat number wrong?",
              { name: f.name.trim(), owner: owner.name },
            )}
          </p>
          {state.error && !state.error.data?.error?.details?.owner && (
            <p className="error" role="alert">
              {t(errorMessage(state.error))}
            </p>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={state.isLoading}
            onClick={() => save(owner.then, owner)}
          >
            {t("Add as {owner}'s family", { owner: owner.name })}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              addState.reset();
              editState.reset();
              setOwner(null);
            }}
          >
            {t("Change the flat number")}
          </button>
          <button type="button" className="btn btn-outline" onClick={close}>
            {t("Cancel")}
          </button>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      open={open}
      title={t(person ? "Edit person" : parent ? "Add family" : "Add person")}
      onClose={close}
    >
      <form className="stack" ref={form} onSubmit={submit}>
        {parent ? (
          <p className="muted">
            {t("Flat {flat}, {name}'s family", {
              flat: parent.flat,
              name: parent.name,
            })}
          </p>
        ) : (
          <label className="field">
            {t("Role")}
            <select
              value={f.kind}
              onChange={set("kind")}
              disabled={kinds.length < 2}
            >
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {t(KIND[k])}
                </option>
              ))}
            </select>
          </label>
        )}
        {isFamily && !parent && manager && (
          <label className="field">
            {t("Family of")}
            <select value={f.familyOf} onChange={set("familyOf")} required>
              <option value="" disabled>
                {t("Choose a person")}
              </option>
              {heads.map((p) => (
                <option key={p.key} value={p.key}>
                  {t("{name}, flat {flat}", { name: p.name, flat: p.flat })}
                </option>
              ))}
            </select>
          </label>
        )}
        {!isFamily && (
          <label className="field">
            {t(home ? "Flat" : "Flat (needed for a PIN or card)")}
            <input
              value={ownFlatOnly ? flat : f.flat}
              onChange={set("flat")}
              required={home}
              disabled={locked || ownFlatOnly}
              {...flatProps(device, t)}
            />
            {f.kind === "mgmt" && flat && (
              <span className="hint">
                {t(
                  "A building manager with a flat has fewer rights: only their own flat's PINs and activity.",
                )}
              </span>
            )}
          </label>
        )}
        <label className="field">
          {t("Full name")}
          <input
            value={f.name}
            onChange={set("name")}
            required
            maxLength={40}
            autoComplete="off"
            disabled={locked || (!!person && !person.residentId)}
          />
        </label>
        {f.kind === "renter" && (
          <label className="field">
            {t("Rent ends on")}
            <input
              type="date"
              value={f.endsOn}
              onChange={set("endsOn")}
              required
              min={
                f.endsOn && f.endsOn === day(person?.endsAt)
                  ? undefined
                  : day(new Date().toISOString())
              }
            />
            <span className="hint">
              {t("App access, PINs, and cards all stop on this date.")}
            </span>
          </label>
        )}
        {emailShown && (
          <label className="field">
            {t(isFamily ? "Email (optional)" : "Email")}
            <input
              type="email"
              value={f.email}
              onChange={set("email")}
              required={!isFamily && (!home || !person)}
              maxLength={191}
              autoComplete="off"
              disabled={!!person?.app}
            />
            {!person?.app && (
              <span className="hint">
                {t(
                  isFamily
                    ? "Without an email they use a PIN or card only."
                    : "New to the app? They get a one-time password to sign in.",
                )}
              </span>
            )}
          </label>
        )}
        <PhoneField
          value={f.phone}
          onChange={(phone) => {
            setProblem(null);
            setF({ ...f, phone });
          }}
          disabled={locked}
        />
        {(addsCodes || familyButton) && (
          <div className="field">
            {t("Also add")}
            <div className="person-actions">
              {[
                ...(addsCodes
                  ? [
                      ["pin", "+ PIN"],
                      ["card", "+ Card"],
                    ]
                  : []),
                ...(familyButton ? [["family", "+ Family"]] : []),
              ].map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  className="btn btn-sm btn-outline primary-text"
                  disabled={state.isLoading}
                  onClick={() => saveThen(kind)}
                >
                  {t(label)}
                </button>
              ))}
            </div>
          </div>
        )}
        {(problem || state.error) && (
          <p className="error" role="alert">
            {t(problem ?? errorMessage(state.error))}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? t("Saving…") : t("Save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
