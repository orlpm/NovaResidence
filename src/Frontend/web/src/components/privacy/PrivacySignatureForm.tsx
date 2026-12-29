import { useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { PenLine } from 'lucide-react'
import { privacyService, type PrivacyNotice, type PrivacyStatus } from '../../lib/privacyService'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { privacyThemes, type PrivacyFamily } from './privacyTheme'

interface Props {
  notice: PrivacyNotice
  family: PrivacyFamily
  onSigned: (status: PrivacyStatus) => void
  onDecline?: () => void
}

export default function PrivacySignatureForm({ notice, family, onSigned, onDecline }: Props) {
  const theme = privacyThemes[family]
  const [accepted, setAccepted] = useState(false)
  const [secondary, setSecondary] = useState(false)
  const [signerName, setSignerName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const ready = accepted && signerName.trim().length >= 3 && !saving

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    setSaving(true)
    setError('')
    try {
      const status = await privacyService.accept(notice, signerName.trim(), secondary)
      toast.success('Aviso de privacidad firmado')
      onSigned(status)
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, 'No se pudo guardar tu firma.')
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className={`flex items-start gap-3 text-sm ${theme.body}`}>
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          className="mt-0.5 h-4 w-4 flex-shrink-0 accent-sky-600"
        />
        <span>Leí y acepto el aviso de privacidad, versión {notice.version}.</span>
      </label>
      <label className={`flex items-start gap-3 text-sm ${theme.body}`}>
        <input
          type="checkbox"
          checked={secondary}
          onChange={(event) => setSecondary(event.target.checked)}
          className="mt-0.5 h-4 w-4 flex-shrink-0 accent-sky-600"
        />
        <span>{notice.secondaryPurposeLabel}</span>
      </label>
      <div className="space-y-1">
        <label htmlFor="privacy-signer" className={`block text-sm font-medium ${theme.title}`}>
          Firma con tu nombre completo
        </label>
        <input
          id="privacy-signer"
          value={signerName}
          onChange={(event) => setSignerName(event.target.value)}
          maxLength={160}
          autoComplete="name"
          placeholder="Nombre y apellidos"
          className={theme.input}
        />
        <p className={`text-xs ${theme.muted}`}>Guardamos tu nombre, la fecha y la versión aceptada como constancia.</p>
      </div>
      {error && (
        <p role="alert" className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-sm text-red-800 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {onDecline && (
          <button type="button" onClick={onDecline} className={`flex-1 ${theme.secondary}`}>
            Cerrar sesión
          </button>
        )}
        <button type="submit" disabled={!ready} className={`flex-1 ${theme.primary}`}>
          <PenLine className="w-5 h-5" />
          {saving ? 'Guardando...' : 'Firmar y continuar'}
        </button>
      </div>
    </form>
  )
}
