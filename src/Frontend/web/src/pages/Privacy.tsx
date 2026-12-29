import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import Navbar from '../components/Navbar'
import PrivacyNoticeContent from '../components/privacy/PrivacyNoticeContent'
import PrivacySignatureForm from '../components/privacy/PrivacySignatureForm'
import { useAuthStore } from '../stores/authStore'
import { formatPrivacyDate, privacyService, type PrivacyNotice, type PrivacyStatus } from '../lib/privacyService'

export default function Privacy() {
  const { isAuthenticated, user } = useAuthStore()
  const userId = isAuthenticated ? user?.id : undefined
  const [notice, setNotice] = useState<PrivacyNotice | null>(null)
  const [status, setStatus] = useState<PrivacyStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      if (userId) {
        const next = await privacyService.getStatus()
        setStatus(next)
        setNotice(next.notice)
      } else {
        setStatus(null)
        setNotice(await privacyService.getNotice())
      }
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = 'Aviso de privacidad | DomusCond'
    void load()
    return () => { document.title = 'DomusCond - Administración de Condominios' }
  }, [load])

  const signed = (next: PrivacyStatus) => {
    setStatus(next)
    window.dispatchEvent(new CustomEvent('privacy:signed', { detail: next }))
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-24 sm:pt-32 pb-16 space-y-6">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:text-sky-600 dark:text-sky-300 dark:hover:text-sky-200 transition-colors">
          <ArrowLeft className="h-4 w-4" />
          {userId ? 'Volver a mi panel' : 'Volver al inicio'}
        </Link>

        <header>
          <h1 className="text-3xl sm:text-4xl font-black text-gray-900 dark:text-white">Aviso de privacidad</h1>
          {notice && (
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Versión {notice.version} · Vigente desde el {formatPrivacyDate(notice.effectiveDate)} · {notice.audienceLabel}
            </p>
          )}
        </header>

        {loading && (
          <div className="flex justify-center py-12">
            <div className="animate-spin w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full" />
          </div>
        )}

        {failed && (
          <div role="alert" className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-800 dark:text-red-400 space-y-3">
            <p>No pudimos cargar el aviso de privacidad. También puedes solicitarlo en contacto@domuscond.com.</p>
            <button type="button" onClick={() => void load()} className="px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl font-medium hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
              Reintentar
            </button>
          </div>
        )}

        {!loading && !failed && notice && (
          <>
            <article className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5 sm:p-8">
              <PrivacyNoticeContent notice={notice} />
            </article>

            <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5 sm:p-8 space-y-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Tu aceptación</h2>
              {!status && (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  <Link to="/auth/login" className="font-semibold text-sky-600 dark:text-sky-400">Inicia sesión</Link> para firmar este aviso con tu cuenta.
                </p>
              )}
              {status?.acceptance && (
                <div className="flex items-start gap-3 text-sm text-gray-700 dark:text-gray-300">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-green-600 dark:text-green-400" />
                  <p>
                    Firmado por <strong>{status.acceptance.signerName}</strong> el {formatPrivacyDate(status.acceptance.acceptedAt)}.
                    {' '}Comunicaciones comerciales: {status.acceptance.acceptsSecondaryPurposes ? 'autorizadas' : 'no autorizadas'}.
                  </p>
                </div>
              )}
              {status && !status.accepted && (
                <PrivacySignatureForm notice={notice} family="admin" onSigned={signed} />
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}
