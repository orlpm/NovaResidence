import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { accountService } from '@novaresidence/shared'

export interface NativePushResult {
  ok: boolean
  message: string
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false
  })
})

export async function enableNativePush(): Promise<NativePushResult> {
  const current = await Notifications.getPermissionsAsync()
  const next = current.status === 'granted' ? current : await Notifications.requestPermissionsAsync()
  if (next.status !== 'granted') {
    return { ok: false, message: 'El sistema no dio permiso para avisos.' }
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.easConfig?.projectId

  if (!projectId) {
    return {
      ok: false,
      message: 'Falta el identificador del proyecto Expo para pedir el token de Apple o Android. La pantalla ya usa el mismo registro.'
    }
  }

  const token = await Notifications.getExpoPushTokenAsync({ projectId })
  await accountService.registerPushDevice({
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    provider: 'expo',
    token: token.data
  })

  return {
    ok: true,
    message: Platform.OS === 'ios'
      ? 'Avisos de Apple activados en este iPhone.'
      : 'Avisos de Android activados en este dispositivo.'
  }
}
