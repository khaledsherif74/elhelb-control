import { Link } from 'react-router'
import { useT } from '../i18n'

export default function NotFound() {
  const t = useT()
  return (
    <section className="stack">
      <h1>{t('Page not found')}</h1>
      <Link to="/">{t('Back to devices')}</Link>
    </section>
  )
}
