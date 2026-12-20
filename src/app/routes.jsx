import Root from "../components/Root";
import RequireAuth from "../features/auth/RequireAuth";
import AuthPage from "../features/auth/AuthPage";
import Layout from "../components/Layout";
import DevicesPage from "../features/devices/DevicesPage";
import GatePage from "../features/gate/GatePage";
import NotificationsPage from "../features/notifications/NotificationsPage";
import SettingsPage from "../features/settings/SettingsPage";
import AccountPage from "../features/account/AccountPage";
import NotFound from "../pages/NotFound";
import AdminLayout from "../features/admin/AdminLayout";
import AdminGate from "../features/admin/AdminGate";
import BluetoothDiagnostics from "../features/gate/BluetoothDiagnostics";

import {
  AdminAudit,
  AdminFirmware,
  AdminGates,
  AdminInventory,
  AdminOverview,
  AdminUsers,
} from "../features/admin/AdminPages";
import AdminRoles from "../features/admin/AdminRoles";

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
            element: <Layout />,
            children: [
              { index: true, element: <DevicesPage /> },
              { path: "devices/:id", element: <GatePage /> },
              { path: "notifications", element: <NotificationsPage /> },
              { path: "settings", element: <SettingsPage /> },
              { path: "account", element: <AccountPage /> },
              {
                path: "admin",
                element: <AdminLayout />,
                children: [
                  { index: true, element: <AdminOverview /> },
                  { path: "gates", element: <AdminGates /> },
                  { path: "gates/:id", element: <AdminGate /> },
                  { path: "inventory", element: <AdminInventory /> },
                  { path: "users", element: <AdminUsers /> },
                  { path: "firmware", element: <AdminFirmware /> },
                  { path: "audit", element: <AdminAudit /> },
                  { path: "roles", element: <AdminRoles /> },
                ],
              },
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
