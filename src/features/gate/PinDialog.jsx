import { useEffect, useState } from 'react'
import Dialog from '../../components/Dialog'
import { useAddPinMutation } from './gateApi'
import { errorMessage } from '../../app/api'
import { generatePin } from './pin'
import { useT } from '../../i18n'
import LabelField from './LabelField'

export default function PinDialog({ device, open, resident, installer = false, onClose }) {
  const [add, { isLoading, error, reset }] = useAddPinMutation()
  const [pin, setPin] = useState('')
  const [duress, setDuress] = useState(false)
  const [label, setLabel] = useState('')
  const { rules } = device
  const { min, max } = rules.pinLength
  const t = useT()

  useEffect(() => {
    if (open) {
      setPin('')
      setDuress(false)
      setLabel('')
    }
  }, [open])

  const close = () => {
    reset()
    onClose()
  }
  const submit = async (e) => {
    e.preventDefault()
    try {
      await add({ deviceId: device.id, residentId: installer ? 'installer' : resident.id, pin, ...(!installer && { duress: rules.duress === 'checkbox' && duress }), ...(label.trim() && { label: label.trim() }) }).unwrap()
      close()
    } catch {
      /* shown below */
    }
  }

  return (
    <Dialog open={open} title={installer ? t('New installer PIN') : t('New PIN for {name}', { name: resident?.name ?? '' })} onClose={close}>
      <form className="stack" onSubmit={submit}>
        <div className="field">
          <label htmlFor="res-pin">{t('PIN (digits only)')}</label>
          <div className="input-row">
            <input id="res-pin" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} inputMode="numeric"
              pattern={`\\d{${min},${max}}`} title={installer ? t('{n} digits', { n: max }) : t('{min}-{max} digits', { min, max })} required autoComplete="off" />
            <button type="button" className="btn btn-outline" onClick={() => setPin(generatePin(rules))}>{t('Generate')}</button>
          </div>
          <span className="hint">{installer ? t('Exactly {n} digits.', { n: max }) : t('{min}-{max} digits. On the keypad: type the PIN, then #.', { min, max })}</span>
        </div>
        {rules.features?.codeLabels && <LabelField value={label} onChange={setLabel} />}
        {installer ? null : rules.duress === 'checkbox' ? (
          <label className="check">
            <input type="checkbox" checked={duress} onChange={(e) => setDuress(e.target.checked)} />
            {t('Duress PIN: opens the gate and raises a silent alarm')}
          </label>
        ) : (
          <p className="hint">{t('Under threat, type this PIN backwards: it opens the gate and raises a silent alarm.')}</p>
        )}
        {error && <p className="error" role="alert">{t(errorMessage(error))}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={close}>{t('Cancel')}</button>
          <button className="btn btn-primary" disabled={isLoading}>{isLoading ? t('Saving…') : t('Save PIN')}</button>
        </div>
      </form>
    </Dialog>
  )
}
