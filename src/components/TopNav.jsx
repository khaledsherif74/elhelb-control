import { NavLink, Link } from 'react-router'
import { useGetMeQuery } from '../features/auth/authApi'
import GateIcon from './GateIcon'
import { useT } from '../i18n'
import { useGetNotificationsQuery } from '../features/notifications/notificationsApi'

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'

export default function TopNav() {
  const { data: me } = useGetMeQuery()
  const { data: notes } = useGetNotificationsQuery({})
  const t = useT()
  const unread = notes?.unreadCount ?? 0
  return (
    <header className="topnav">
      <div className="topnav-inner">
        <Link to="/" className="brand">
          <span className="brand-mark"><GateIcon size={20} strokeWidth={1.8} /></span>
          <span className="brand-name">{t('Gate Control')}</span>
        </Link>
        <nav aria-label={t('Main')} className="topnav-links">
          <NavLink to="/" end>{t('Devices')}</NavLink>
          <NavLink to="/notifications">
            {t('Notifications')}
            {unread > 0 && <span className="badge" aria-label={t('{n} unread', { n: unread })}>{unread > 99 ? '99+' : unread}</span>}
          </NavLink>
          {me?.role === 'ADMIN' && <NavLink to="/admin">{t('Admin')}</NavLink>}
        </nav>
        <Link to="/account" className="avatar-link" aria-label={t('Account')}>
          <span className="avatar">{initials(me?.name)}</span>
          <span className="avatar-name">{me?.name?.split(' ')[0]}</span>
        </Link>
      </div>
    </header>
  )
}
