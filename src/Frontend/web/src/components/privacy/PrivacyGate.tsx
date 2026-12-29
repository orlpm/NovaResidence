import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'
import { formatPrivacyDate, privacyService, type PrivacyStatus } from '../../lib/privacyService'
import PrivacyNoticeContent from './PrivacyNoticeContent'
import PrivacySignatureForm from './PrivacySignatureForm'
import { privacyFamilyFor, privacyThemes } from './privacyTheme'

const PUBLIC_PREFIXES = ['/home', '/auth', '/alta-administrador', '/invitation', '/privacidad', '/unauthorized']

export default function PrivacyGate() {
  const { isAuthenticated, user, logout } = useAuthStore()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [status, setStatus] = useState<PrivacyStatus | null>(null)
  const userId = isAuthenticated ? user?.id : undefined
  const onPublicPage = pathname === '/' || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))

  useEffect(() => {
    setStatus(null)
    if (!userId) return
    let active = true
    privacyService.getStatus()
      .then((next) => { if (active) setStatus(next) })
      .catch(() => { if (active) setStatus(null) })
    return () => { active = false }
  }, [userId])

  useEffect(() => {
    const refresh = (event: Event) => setStatus((event as CustomEvent<PrivacyStatus>).detail)
    window.addEventListener('privacy:signed', refresh)
    return () => window.removeEventListener('privacy:signed', refresh)
  }, [])

  if (!userId || !status || status.accepted || onPublicPage) return null

  const family = privacyFamilyFor(user?.role)
  const theme = privacyThemes[family]

  const decline = async () => {
    await logout()
    navigate('/auth/login', { replace: true })
  }

  return (
    <div className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-gate-title"
        className={`w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 ${theme.panel}`}
      >
        <div>
          <h1 id="privacy-gate-title" className={`text-2xl font-bold ${theme.title}`}>{status.notice.title}</h1>
          <p className={`mt-1 text-sm ${theme.muted}`}>
            Versión {status.notice.version} · Vigente desde el {formatPrivacyDate(status.notice.effectiveDate)}
          </p>
        </div>
        <p className={`text-sm leading-6 ${theme.body}`}>{status.notice.summary}</p>
        <div className={`max-h-64 overflow-y-auto p-4 ${theme.box}`} tabIndex={0} aria-label="Texto completo del aviso de privacidad">
          <PrivacyNoticeContent notice={status.notice} family={family} />
        </div>
        <PrivacySignatureForm notice={status.notice} family={family} onSigned={setStatus} onDecline={decline} />
      </div>
    </div>
  )
}
