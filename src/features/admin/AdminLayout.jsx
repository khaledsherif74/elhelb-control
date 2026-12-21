import { Link, NavLink, Outlet } from "react-router";
import { useGetMeQuery } from "../auth/authApi";
import NotFound from "../../pages/NotFound";
import GateIcon from "../../components/GateIcon";
import AskHost from "../../components/AskHost";
import { initials } from "../../components/TopNav";
import useLiveUpdates from "../live/useLiveUpdates";
import { useT } from "../../i18n";

const NAV = [
  ["/admin", "Overview", true],
  ["/admin/gates", "Gates"],
  ["/admin/inventory", "Inventory"],
  ["/admin/users", "Users"],
  ["/admin/roles", "Roles"],
  ["/admin/firmware", "Firmware"],
  ["/admin/audit", "Audit log"],
];

// The admin console has its own top bar (not the app's), kept on phones with scrolling links.
export default function AdminLayout() {
  const t = useT();
  useLiveUpdates();
  const { data: me, isLoading } = useGetMeQuery();
  if (isLoading)
    return (
      <p className="muted page" role="status">
        {t("Loading…")}
      </p>
    );
  if (me?.role !== "ADMIN")
    return (
      <main className="page">
        <NotFound />
      </main>
    );
  return (
    <div className="app">
      <header className="admin-topnav">
        <div className="admin-topnav-inner">
          <Link to="/admin" className="brand">
            <span className="brand-mark">
              <GateIcon size={20} strokeWidth={1.8} />
            </span>
            <span className="brand-name">{t("Gate Control")}</span>
            <span className="admin-tag">{t("ADMIN")}</span>
          </Link>
          <nav className="admin-links" aria-label={t("Admin")}>
            {NAV.map(([to, label, end]) => (
              <NavLink key={to} to={to} end={end}>
                {t(label)}
              </NavLink>
            ))}
          </nav>
          <div className="admin-topnav-end">
            <Link to="/" className="btn btn-outline btn-sm">
              {t("Open app")}
            </Link>
            <Link to="/account" className="avatar" aria-label={t("Account")}>
              {initials(me?.name)}
            </Link>
          </div>
        </div>
      </header>
      <main className="page admin-main stack">
        <Outlet />
      </main>
      <AskHost />
    </div>
  );
}
