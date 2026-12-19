import { NavLink, Outlet } from "react-router";
import { useGetMeQuery } from "../auth/authApi";
import NotFound from "../../pages/NotFound";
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

export default function AdminLayout() {
  const t = useT();
  const { data: me, isLoading } = useGetMeQuery();
  if (isLoading)
    return (
      <p className="muted" role="status">
        {t("Loading…")}
      </p>
    );
  if (me?.role !== "ADMIN") return <NotFound />;
  return (
    <div className="admin-layout">
      <nav className="admin-nav" aria-label={t("Admin")}>
        <p className="group-title">{t("Admin console")}</p>
        {NAV.map(([to, label, end]) => (
          <NavLink key={to} to={to} end={end}>
            {t(label)}
          </NavLink>
        ))}
      </nav>
      <div className="admin-main stack">
        <Outlet />
      </div>
    </div>
  );
}
