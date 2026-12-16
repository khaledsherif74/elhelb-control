import { useState } from 'react'
import { useDeleteGuestPinMutation, useGetGuestPinsQuery, useSetGuestPinStatusMutation } from './gateApi'
import { errorMessage } from '../../app/api'
import { when, timeOf, isTodayIso } from './pin'
import GuestPinDialog from './GuestPinDialog'
import { useT } from '../../i18n'
import { confirmAction } from '../../components/AskHost'

function subtitle(g, t) {
  if (g.status === 'used') {
    if (!g.usedAt) return t('Used')
    return isTodayIso(g.usedAt) ? t('Used at {time} today', { time: timeOf(g.usedAt) }) : t('Used {when}', { when: when(g.usedAt, t) })
  }
  if (g.status === 'blocked') return t('Blocked')
  if (g.status === 'expired') return t('Expired {when}', { when: when(g.expiresAt, t) })
  return g.expiresAt ? t('One use, expires {when}', { when: when(g.expiresAt, t) }) : t('One use, no expiry')
}

const STATUS = { active: 'Active', used: 'Used', blocked: 'Blocked', expired: 'Expired' }

function GuestPinCard({ device, g }) {
  const [setStatus, statusState] = useSetGuestPinStatusMutation()
  const [remove, removeState] = useDeleteGuestPinMutation()
  const t = useT()
  const live = g.status === 'active'
  const args = { deviceId: device.id, guestPinId: g.id }
  const error = statusState.error || removeState.error

  return (
    <article className="card guest" aria-label={t('Guest PIN {name}', { name: g.name })}>
      <div className="guest-head">
        <span className={`pin-badge${live ? '' : ' pin-off'}${g.masked.length > 8 ? ' pin-long' : ''}`}>{g.masked}</span>
        <div className="guest-text">
          <span className="strong">{g.name}</span>
          <span className="muted small">{subtitle(g, t)}</span>
          {g.short && <span className="cred-warn">{t("Too short for this gate. Delete it and make a longer one.")}</span>}
        </div>
        <span className={`pill${live ? ' pill-ok' : ''}`}>{t(STATUS[g.status])}</span>
      </div>
      {error && <p className="error small" role="alert">{t(errorMessage(error))}</p>}
      <div className="row-actions">
        {live ? (
          <button className="btn btn-sm btn-outline push-end" onClick={() => setStatus({ ...args, allow: false })} disabled={statusState.isLoading}>{t('Block')}</button>
        ) : g.status === 'expired' ? (
          <span className="push-end" />
        ) : (
          <button className="btn btn-sm btn-soft push-end" onClick={() => setStatus({ ...args, allow: true })} disabled={statusState.isLoading}>{t('Allow again')}</button>
        )}
        <button className="btn btn-sm btn-danger-outline" disabled={removeState.isLoading}
          onClick={async () => (await confirmAction(t('Delete guest PIN "{name}"? It stops working on the keypad.', { name: g.name }), { danger: true, confirmLabel: t('Delete') })) && remove(args)}>{t('Delete')}</button>
      </div>
    </article>
  )
}

export default function GuestPins({ device }) {
  const { data: pins = [], isLoading, error } = useGetGuestPinsQuery(device.id)
  const [adding, setAdding] = useState(false)
  const t = useT()
  return (
    <section className="stack" aria-labelledby="guest-title">
      <div className="section-head">
        <h2 id="guest-title">{t('Guest PINs')}</h2>
        <button className="btn btn-sm btn-soft" onClick={() => setAdding(true)}>{t('+ New PIN')}</button>
      </div>
      {isLoading && <p className="muted">{t('Loading…')}</p>}
      {error && <p className="error" role="alert">{t(errorMessage(error))}</p>}
      {!isLoading && !error && pins.length === 0 && <p className="muted">{t('No guest PINs. Create a one-time PIN for a visitor.')}</p>}
      <div className="guest-grid">
        {pins.map((g) => <GuestPinCard key={g.id} device={device} g={g} />)}
      </div>
      <GuestPinDialog device={device} open={adding} onClose={() => setAdding(false)} />
    </section>
  )
}
