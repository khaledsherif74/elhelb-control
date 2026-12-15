import Root from '../components/Root'
import RequireAuth from '../features/auth/RequireAuth'
import AuthPage from '../features/auth/AuthPage'
import Layout from '../components/Layout'
import DevicesPage from '../features/devices/DevicesPage'
import GatePage from '../features/gate/GatePage'
import NotificationsPage from '../features/notifications/NotificationsPage'
import SettingsPage from '../features/settings/SettingsPage'
import AccountPage from '../features/account/AccountPage'
import NotFound from '../pages/NotFound'

export const routes = [
  {
    element: <Root />,
    children: [
      { path: '/login', element: <AuthPage mode="login" /> },
      { path: '/signup', element: <AuthPage mode="signup" /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <Layout />,
            children: [
              { index: true, element: <DevicesPage /> },
              { path: 'devices/:id', element: <GatePage /> },
              { path: 'notifications', element: <NotificationsPage /> },
              { path: 'settings', element: <SettingsPage /> },
              { path: 'account', element: <AccountPage /> },
              { path: '*', element: <NotFound /> },
            ],
          },
        ],
      },
    ],
  },
]
