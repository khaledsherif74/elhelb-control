import Root from "../components/Root";
import RequireAuth from "../features/auth/RequireAuth";
import AuthPage from "../features/auth/AuthPage";
import Layout from "../components/Layout";
import DevicesPage from "../features/devices/DevicesPage";
import GatePage from "../features/gate/GatePage";
import NotificationsPage from "../features/notifications/NotificationsPage";
import SettingsPage, {
  GeneralSettings,
  NotificationSettings,
} from "../features/settings/SettingsPage";
import { GateSettingsPage } from "../features/settings/GateSettingsPanel";
import AccountPage from "../features/account/AccountPage";
import NotFound from "../pages/NotFound";
import AdminLayout from "../features/admin/AdminLayout";
import AdminGate from "../features/admin/AdminGate";
import AdminUser from "../features/admin/AdminUser";
import BluetoothDiagnostics from "../features/gate/BluetoothDiagnostics";
import InstallGuide from "../features/install/InstallGuide";

import {
  AdminAudit,
  AdminFirmware,
  AdminGates,
  AdminInventory,
  AdminOverview,
  AdminUsers,
} from "../features/admin/AdminPages";
import AdminRoles from "../features/admin/AdminRoles";
import AdminAccount from "../features/admin/AdminAccount";

export const routes = [
  {
    element: <Root />,
    children: [
      { path: "/login", element: <AuthPage mode="login" /> },
      { path: "/signup", element: <AuthPage mode="signup" /> },
      {
        element: <RequireAuth />,
        children: [
          {
            path: "admin",
            element: <AdminLayout />,
            children: [
              { index: true, element: <AdminOverview /> },
              { path: "gates", element: <AdminGates /> },
              { path: "gates/:id", element: <AdminGate /> },
              { path: "inventory", element: <AdminInventory /> },
              { path: "users", element: <AdminUsers /> },
              { path: "users/:id", element: <AdminUser /> },
              { path: "firmware", element: <AdminFirmware /> },
              { path: "audit", element: <AdminAudit /> },
              { path: "roles", element: <AdminRoles /> },
              { path: "account", element: <AdminAccount /> },
            ],
          },
          {
            element: <Layout />,
            children: [
              { index: true, element: <DevicesPage /> },
              { path: "devices/:id", element: <GatePage /> },
              { path: "install", element: <InstallGuide /> },
              { path: "install/:id", element: <InstallGuide key="claimed" /> },
              { path: "notifications", element: <NotificationsPage /> },
              { path: "settings", element: <SettingsPage /> },
              { path: "settings/general", element: <GeneralSettings /> },
              {
                path: "settings/notifications",
                element: <NotificationSettings />,
              },
              {
                path: "settings/gate/:id/:page",
                element: <GateSettingsPage />,
              },
              { path: "account", element: <AccountPage /> },
              {
                path: "diagnostics/bluetooth",
                element: <BluetoothDiagnostics />,
              },
              { path: "*", element: <NotFound /> },
            ],
          },
        ],
      },
    ],
  },
];
