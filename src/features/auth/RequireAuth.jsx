import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router";
import { refreshSession } from "./refreshSession";
import ChoosePassword from "./ChoosePassword";
import { useT } from "../../i18n";

function onlyOneTime(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return !!JSON.parse(atob(part)).chg;
  } catch {
    return false;
  }
}

export default function RequireAuth() {
  const oneTime = useSelector((s) => onlyOneTime(s.auth.accessToken));
  const status = useSelector((s) => s.auth.status);
  const dispatch = useDispatch();
  const location = useLocation();
  const t = useT();

  useEffect(() => {
    if (status === "checking") refreshSession(dispatch);
  }, [status, dispatch]);

  if (status === "in") return oneTime ? <ChoosePassword /> : <Outlet />;
  if (status === "out")
    return <Navigate to="/login" replace state={{ from: location }} />;
  if (status === "unreachable")
    return (
      <main className="auth">
        <div className="card auth-card center">
          <p role="alert">{t("Cannot reach the server.")}</p>
          <button
            className="btn btn-primary"
            onClick={() => refreshSession(dispatch)}
          >
            {t("Try again")}
          </button>
        </div>
      </main>
    );
  return (
    <p className="loading" role="status">
      {t("Loading…")}
    </p>
  );
}
