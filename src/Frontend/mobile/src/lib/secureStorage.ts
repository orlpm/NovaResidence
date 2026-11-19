import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const memoryFallback = new Map<string, string>()

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          return localStorage.getItem(key)
        }
        return memoryFallback.get(key) ?? null
      }
      return await SecureStore.getItemAsync(key)
    } catch {
      return memoryFallback.get(key) ?? null
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      memoryFallback.set(key, value)
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, value)
        }
        return
      }
      await SecureStore.setItemAsync(key, value)
    } catch {
      // Fallback already saved in memory
    }
  },

  async removeItem(key: string): Promise<void> {
    try {
      memoryFallback.delete(key)
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(key)
        }
        return
      }
      await SecureStore.deleteItemAsync(key)
    } catch {
      // Ignore deletion errors
    }
  }
}
