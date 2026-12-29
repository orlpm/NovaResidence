import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { privacyService } from '../../lib/privacyService'

const FALLBACK =
  'DomusCond, con domicilio en Ciudad de México, México, trata tus datos de identificación, contacto, unidad y pagos ' +
  'para operar tu cuenta y la administración de tu condominio. No solicitamos datos personales sensibles. ' +
  'Las comunicaciones comerciales son opcionales. Puedes limitar el uso de tus datos escribiendo a contacto@domuscond.com.'

let cachedSummary: string | null = null

export default function SimplifiedPrivacyNotice() {
  const [summary, setSummary] = useState(cachedSummary ?? FALLBACK)

  useEffect(() => {
    if (cachedSummary) return
    let active = true
    privacyService.getNotice()
      .then((notice) => {
        cachedSummary = notice.summary
        if (active) setSummary(notice.summary)
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  return (
    <p data-testid="simplified-privacy-notice" className="text-xs leading-5 text-gray-500 dark:text-gray-400">
      {summary}{' '}
      <Link to="/privacidad" target="_blank" rel="noopener" className="font-semibold text-sky-600 dark:text-sky-400">
        Consulta el aviso de privacidad integral
      </Link>.
    </p>
  )
}
