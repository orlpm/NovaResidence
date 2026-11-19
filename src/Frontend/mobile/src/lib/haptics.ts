import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

export const haptics = {
  async light(): Promise<void> {
    if (Platform.OS === 'web') return
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    } catch {
      // Ignore on unsupported devices
    }
  },

  async medium(): Promise<void> {
    if (Platform.OS === 'web') return
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    } catch {
      // Ignore on unsupported devices
    }
  },

  async heavy(): Promise<void> {
    if (Platform.OS === 'web') return
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
    } catch {
      // Ignore on unsupported devices
    }
  },

  async success(): Promise<void> {
    if (Platform.OS === 'web') return
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch {
      // Ignore on unsupported devices
    }
  },

  async warning(): Promise<void> {
    if (Platform.OS === 'web') return
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    } catch {
      // Ignore on unsupported devices
    }
  },

  async error(): Promise<void> {
    if (Platform.OS === 'web') return
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    } catch {
      // Ignore on unsupported devices
    }
  }
}
