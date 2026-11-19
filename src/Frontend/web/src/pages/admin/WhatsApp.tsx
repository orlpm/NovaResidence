import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { apiClient } from '../../lib/apiClient'
import { condominiumService, type UserCondominiumDto } from '../../lib/condominiumService'
import { useAuthStore } from '../../stores/authStore'

type SessionView = {
  status: string
  phoneNumberId?: string
  displayPhoneLast4?: string
}

type InboxItem = {
  id: string
  receivedAt: string
  fromLast4: string
  residentName?: string | null
  body: string
  effect: string
}

const fieldClass = 'w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-transparent'
const primaryClass = 'inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white rounded-xl font-medium shadow-lg shadow-sky-500/25 hover:shadow-sky-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed'

const effects: Record<string, string> = {
  pendiente: 'Pendiente',
  guardado: 'Guardado',
  baja: 'Apagó WhatsApp',
  asistencia_confirmada: 'Confirmó asistencia',
  visita_autorizada: 'Autorizó la visita',
  pagado_sin_liquidar: 'Avisó un pago'
}

export default function WhatsAppLine() {
  const { user } = useAuthStore()
  const [condominiums, setCondominiums] = useState<UserCondominiumDto[]>([])
  const [condominiumId, setCondominiumId] = useState('')
  const [session, setSession] = useState<SessionView | null>(null)
  const [inbox, setInbox] = useState<InboxItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [wabaId, setWabaId] = useState('')
  const [phoneNumberId, setPhoneNumberId] = useState('')
  const [displayPhone, setDisplayPhone] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    condominiumService.getAllCondominiums(user?.id).then(data => {
      setCondominiums(data)
      if (data[0]) setCondominiumId(data[0].id)
    }).catch(() => setError('No se pudieron cargar los condominios'))
  }, [user?.id])

  useEffect(() => {
    if (!condominiumId) return
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      apiClient.get<SessionView>(`/condominiums/${condominiumId}/whatsapp/session`),
      apiClient.get<InboxItem[]>(`/condominiums/${condominiumId}/whatsapp/inbox`)
    ]).then(([sessionResponse, inboxResponse]) => {
      if (!active) return
      setSession(sessionResponse.data)
      setInbox(inboxResponse.data)
    }).catch(() => {
      if (active) setError('No se pudo cargar la línea de WhatsApp')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [condominiumId])

  const connect = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      await apiClient.post(`/condominiums/${condominiumId}/whatsapp/session`, {
        wabaId, phoneNumberId, displayPhone, accessToken
      })
      setAccessToken('')
      toast.success('Línea conectada')
      const [sessionResponse, inboxResponse] = await Promise.all([
        apiClient.get<SessionView>(`/condominiums/${condominiumId}/whatsapp/session`),
        apiClient.get<InboxItem[]>(`/condominiums/${condominiumId}/whatsapp/inbox`)
      ])
      setSession(sessionResponse.data)
      setInbox(inboxResponse.data)
    } catch {
      toast.error('No se pudo conectar la línea')
    } finally {
      setSaving(false)
    }
  }

  const disconnect = async () => {
    try {
      await apiClient.delete(`/condominiums/${condominiumId}/whatsapp/session`)
      toast.success('Línea desconectada')
      setSession({ status: 'Revoked' })
    } catch {
      toast.error('No se pudo desconectar la línea')
    }
  }

  const connected = session?.status === 'Connected'

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">WhatsApp</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Conecta la línea del condominio y revisa lo que responden los residentes.</p>
        </div>
      </div>

      <select className={`${fieldClass} md:w-96`} value={condominiumId} onChange={event => setCondominiumId(event.target.value)}>
        {condominiums.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>

      {error && <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-800 dark:text-red-400">{error}</div>}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <>
          <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Línea</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {connected
                    ? `Conectada. Terminación ${session?.displayPhoneLast4}.`
                    : 'Este condominio no tiene una línea conectada.'}
                </p>
              </div>
              {connected && (
                <button type="button" className="px-4 py-2.5 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition-colors" onClick={disconnect}>
                  Desconectar
                </button>
              )}
            </div>
            <form onSubmit={connect} className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input className={fieldClass} value={wabaId} onChange={event => setWabaId(event.target.value)} placeholder="Identificador de la cuenta de mensajes" inputMode="numeric" required />
              <input className={fieldClass} value={phoneNumberId} onChange={event => setPhoneNumberId(event.target.value)} placeholder="Phone number ID" inputMode="numeric" required />
              <input className={fieldClass} value={displayPhone} onChange={event => setDisplayPhone(event.target.value)} placeholder="Teléfono visible, 10 dígitos" inputMode="numeric" required />
              <input className={fieldClass} type="password" autoComplete="off" value={accessToken} onChange={event => setAccessToken(event.target.value)} placeholder="Token de la línea" required />
              <button className={primaryClass} type="submit" disabled={saving || !condominiumId}>Conectar línea</button>
            </form>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Respuestas</h2>
            {inbox.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-700">
                <p className="text-sm text-gray-500 dark:text-gray-400">Todavía no hay respuestas.</p>
              </div>
            ) : (
              <div className="overflow-x-auto bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead className="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      {['Hora', 'De', 'Mensaje', 'Efecto'].map(label => (
                        <th key={label} className="px-6 py-4 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-300">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {inbox.map(item => (
                      <tr key={item.id}>
                        <td className="px-6 py-4 text-sm text-gray-900 dark:text-white whitespace-nowrap">{new Date(item.receivedAt).toLocaleString('es-MX')}</td>
                        <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">
                          {item.residentName || 'Residente'}
                          <span className="block text-sm text-gray-500 dark:text-gray-400">•••• {item.fromLast4}</span>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">{item.body}</td>
                        <td className="px-6 py-4 text-sm">
                          <span className="px-2 py-1 text-xs font-medium rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400">
                            {effects[item.effect] || 'Guardado'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
