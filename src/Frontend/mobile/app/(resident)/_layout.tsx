import React from 'react'
import { Tabs } from 'expo-router'
import { Home, QrCode, CreditCard, Compass } from 'lucide-react-native'
import { useTabScreenOptions } from '../../src/theme/useTabScreenOptions'

export default function ResidentTabsLayout() {
  const screenOptions = useTabScreenOptions()
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Mi Hogar',
          tabBarIcon: ({ color }) => <Home size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="visits"
        options={{
          title: 'Visitas QR',
          tabBarIcon: ({ color }) => <QrCode size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="payments"
        options={{
          title: 'Pagos',
          tabBarIcon: ({ color }) => <CreditCard size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: 'Comunidad',
          tabBarIcon: ({ color }) => <Compass size={22} color={color} />
        }}
      />
    </Tabs>
  )
}
