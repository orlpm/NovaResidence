import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ShieldCheck, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../stores/authStore'
import { apiClient } from '../lib/apiClient'
import { getApiErrorMessage } from '../lib/apiErrors'
import { formatPrivacyDate, privacyService, type PrivacyStatus } from '../lib/privacyService'
import { privacyFamilyFor, privacyThemes } from '../components/privacy/privacyTheme'

const backgrounds = {
  admin: 'bg-gray-50 dark:bg-gray-950',
  resident: 'bg-neutral-50 dark:bg-neutral-950',
  superadmin: 'bg-gray-900'
}

export default function Account() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const family = privacyFamilyFor(user?.role)
  const theme = privacyThemes[family]
  const [status, setStatus] = useState<PrivacyStatus | null>(null)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const refresh = (event: Event) => setStatus((event as CustomEvent<PrivacyStatus>).detail)
    window.addEventListener('privacy:signed', refresh)
    privacyService.getStatus().then(setStatus).catch(() => setStatus(null))
    return () => window.removeEventListener('privacy:signed', refresh)
  }, [])

  const deleteAccount = async () => {
    setDeleting(true)
    try {
      await apiClient.post('/account/delete', { password, confirmation: confirmation.trim() })
      await logout({ revokeRefreshToken: false })
      toast.success('Cuenta eliminada')
      navigate('/', { replace: true })
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo borrar la cuenta.'))
      setDeleting(false)
    }
  }

  const card = `p-5 sm:p-6 space-y-4 shadow-sm ${theme.panel} ${family === 'superadmin' ? '' : 'border border-gray-200 dark:border-gray-700'}`

  return (
    <div className={`min-h-screen ${backgrounds[family]}`}>
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className={`inline-flex items-center gap-2 text-sm font-semibold ${theme.body}`}>
          <ArrowLeft className="h-4 w-4" />
          Volver a mi panel
        </Link>
        <div>
          <h1 className={`text-2xl font-bold ${theme.title}`}>Mi cuenta</h1>
          <p className={`text-sm ${theme.muted}`}>{user?.firstName} {user?.lastName} · {user?.email}</p>
        </div>

        <section className={card}>
          <h2 className={`flex items-center gap-2 text-lg font-semibold ${theme.title}`}>
            <ShieldCheck className="w-5 h-5" /> Privacidad
          </h2>
          <p className={`text-sm ${theme.body}`}>
            {status?.acceptance
              ? `Firmaste el aviso de privacidad versión ${status.acceptance.version} el ${formatPrivacyDate(status.acceptance.acceptedAt)}.`
              : 'Consulta el aviso de privacidad y firma la versión vigente.'}
          </p>
          <Link to="/privacidad" className={theme.primary}>Ver aviso de privacidad</Link>
        </section>

        <section className={card}>
          <h2 className={`flex items-center gap-2 text-lg font-semibold ${theme.title}`}>
            <Trash2 className="w-5 h-5 text-red-600" /> Borrar mi cuenta
          </h2>
          <p className={`text-sm ${theme.body}`}>
            Se borran tu nombre, correo, teléfono y contraseña. Los cargos, visitas e incidencias del condominio se conservan sin tus datos personales.
          </p>
          <div className="space-y-1">
            <label htmlFor="account-password" className={`block text-sm font-medium ${theme.title}`}>Contraseña</label>
            <input id="account-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={theme.input} />
          </div>
          <div className="space-y-1">
            <label htmlFor="account-confirmation" className={`block text-sm font-medium ${theme.title}`}>Escribe ELIMINAR para confirmar</label>
            <input id="account-confirmation" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className={theme.input} />
          </div>
          <button
            type="button"
            onClick={deleteAccount}
            disabled={deleting || !password || confirmation.trim() !== 'ELIMINAR'}
            className="px-4 py-2.5 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {deleting ? 'Borrando...' : 'Borrar mi cuenta'}
          </button>
        </section>
      </main>
    </div>
  )
}
