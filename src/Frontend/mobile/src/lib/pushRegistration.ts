import { Platform } from 'react-native'
import { accountService } from '@novaresidence/shared'
import { enableNativePush } from './pushNative'

export interface PushRegistrationResult {
  ok: boolean
  message: string
}

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = '='.repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = globalThis.atob(base64)
  const output = new Uint8Array(raw.length)
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index)
  }
  return output
}

async function enableWebPush(): Promise<PushRegistrationResult> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return {
      ok: false,
      message: 'Este navegador no puede mostrar avisos del sistema. Sí puedes consultarlos dentro de la app.'
    }
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    return {
      ok: false,
      message: 'Permiso denegado. Actívalo en el candado de la barra de direcciones y vuelve a intentar.'
    }
  }

  const config = await accountService.getPushConfig()
  if (!config.publicKey) {
    return {
      ok: false,
      message: 'El servidor todavía no tiene las llaves de avisos. Cuando estén, este botón las usará.'
    }
  }

  const registration = await navigator.serviceWorker.register('/push-sw.js')
  await navigator.serviceWorker.ready
  let subscription: PushSubscription
  try {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.publicKey) as BufferSource
    })
  } catch (error) {
    const raw = error instanceof Error ? error.message : ''
    if (/push service|not supported|aborted/i.test(raw)) {
      return {
        ok: false,
        message: 'Este navegador no tiene servicio de avisos. Ábrelo en Chrome, Edge o Safari. En iPhone y Android el mismo botón registra el token del sistema.'
      }
    }
    throw error
  }
  const json = subscription.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return { ok: false, message: 'No se pudo crear la suscripción de este navegador.' }
  }

  await accountService.registerPushDevice({
    platform: 'web',
    provider: 'webpush',
    token: json.endpoint,
    p256dh: json.keys.p256dh,
    authSecret: json.keys.auth
  })

  return {
    ok: true,
    message: 'Avisos activados en este navegador. En iPhone y Android este botón registra el token del sistema.'
  }
}

export function enablePushOnThisDevice(): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') return enableWebPush()
  return enableNativePush()
}

export async function getPushPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'denied'
    if (Notification.permission === 'granted') return 'granted'
    if (Notification.permission === 'denied') return 'denied'
    return 'undetermined'
  }

  const Notifications = await import('expo-notifications')
  const current = await Notifications.getPermissionsAsync()
  if (current.status === 'granted') return 'granted'
  if (current.status === 'denied') return 'denied'
  return 'undetermined'
}

/** Asks once after sign-in on a phone. A denial leaves activation on the account screen. */
export async function requestPushAfterSignIn(): Promise<void> {
  if (Platform.OS === 'web') return
  const status = await getPushPermission()
  if (status === 'denied') return
  try {
    await enableNativePush()
  } catch {
    // The account screen keeps the same button.
  }
}
