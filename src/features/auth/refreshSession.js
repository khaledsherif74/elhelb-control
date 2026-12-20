import { tokenReceived, loggedOut, serverUnreachable } from "./authSlice";
import { clearPasses } from "../gate/bleOpen";

let pending = null;

const withLock = (fn) =>
  navigator.locks ? navigator.locks.request("gate-refresh", fn) : fn();

export function refreshSession(dispatch) {
  pending ??= withLock(() =>
    fetch("/api/auth/refresh", { method: "POST", credentials: "include" }),
  )
    .then(async (res) => {
      if (res.status === 401) {
        clearPasses();
        dispatch(loggedOut());
        return false;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      dispatch(tokenReceived((await res.json()).accessToken));
      return true;
    })
    .catch(() => {
      dispatch(serverUnreachable());
      return false;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}
