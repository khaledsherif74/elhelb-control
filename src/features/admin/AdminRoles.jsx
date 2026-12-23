import { useState } from "react";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";
import {
  useGetAdminGatesQuery,
  useGetPermissionsQuery,
  useSetPermissionMutation,
} from "./adminApi";
import { Loading } from "./AdminPages";

const ROLE = {
  installer: "Installer",
  mgmt: "Building manager",
  mgmtFlat: "Building manager with a flat",
  resident: "Resident",
  renter: "Renter",
  guard: "Guard",
  family: "Family",
};
const PERM = {
  openGate: "Open the gate",
  seeStatus: "See gate status",
  activityLog: "Activity log",
  answerCalls: "Answer flat calls",
  guestPins: "Guest PINs",
  addFamily: "Add family",
  inviteResidents: "Invite new residents",
  createRenter: "Create a renter",
  extendRenter: "Extend a renter's end date",
  editResidents: "Edit residents",
  blockResidents: "Block or unblock residents",
  deleteResidents: "Delete residents",
  credentials: "Add or remove PINs and cards",
  seePinDigits: "See PIN digits",
  unlockKeypad: "Unlock keypad after wrong PINs",
  handleAlarms: "Mark alarms as handled",
  securitySettings: "Security settings",
  alarmSettings: "Gate alarm settings",
  lockSettings: "Lock settings",
  installerMode: "Installer mode and keypad tests",
  restart: "Restart gate",
  cloudLink: "Cloud link settings",
  backup: "Download backup",
  factoryReset: "Restore or factory reset",
  deviceName: "Device name",
  editRoleTable: "Edit the role table",
};

export default function AdminRoles() {
  const t = useT();
  const [gateId, setGateId] = useState(0);
  const gates = useGetAdminGatesQuery({});
  const q = useGetPermissionsQuery(gateId);
  const [save, state] = useSetPermissionMutation();
  const data = q.data;
  return (
    <>
      <h1>{t("Roles")}</h1>
      <p className="muted">
        {t(
          "The defaults apply to every gate. A change for one gate overrides them there. PIN digits are only shown to Dev for now.",
        )}
      </p>
      <label className="field">
        {t("Gate")}
        <select
          value={gateId}
          onChange={(e) => setGateId(Number(e.target.value))}
        >
          <option value={0}>{t("Every gate")}</option>
          {(gates.data ?? []).map((g) => (
            <option key={g.id} value={g.id}>
              {g.name ?? g.uid}
            </option>
          ))}
        </select>
      </label>
      <Loading q={q} />
      {state.error && (
        <p className="error" role="alert">
          {t(errorMessage(state.error))}
        </p>
      )}
      {data && (
        <div className="table-wrap">
          <table className="data-table matrix">
            <thead>
              <tr>
                <th>{t("Permission")}</th>
                {data.roles.map((r) => (
                  <th key={r}>{t(ROLE[r])}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.perms.map((perm) => (
                <tr key={perm}>
                  <td>{t(PERM[perm])}</td>
                  {data.roles.map((role) => {
                    const c = data.cells[perm][role];
                    return (
                      <td
                        key={role}
                        className={c.source !== "default" ? "muted" : undefined}
                      >
                        <select
                          aria-label={`${t(PERM[perm])}: ${t(ROLE[role])}`}
                          value={c.scope}
                          onChange={(e) =>
                            save({ gateId, role, perm, scope: e.target.value })
                          }
                        >
                          <option value="all">{t("All")}</option>
                          <option value="own">{t("Own flat")}</option>
                          <option value="none">{t("None")}</option>
                        </select>
                        {c.source !== "default" && (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={t("Reset to default")}
                            title={t("Reset to default")}
                            onClick={() =>
                              save({ gateId, role, perm, scope: null })
                            }
                          >
                            ↺
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
