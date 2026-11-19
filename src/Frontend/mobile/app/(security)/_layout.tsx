import React from 'react'
import { Tabs } from 'expo-router'
import { Shield, ScanLine, Package, Route } from 'lucide-react-native'
import { useTabScreenOptions } from '../../src/theme/useTabScreenOptions'

export default function SecurityTabsLayout() {
  const screenOptions = useTabScreenOptions('tactical')
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Caseta',
          tabBarIcon: ({ color }) => <Shield size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="scanner"
        options={{
          title: 'Escáner QR',
          tabBarIcon: ({ color }) => <ScanLine size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="packages"
        options={{
          title: 'Paquetería',
          tabBarIcon: ({ color }) => <Package size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="rounds"
        options={{
          title: 'Rondas',
          tabBarIcon: ({ color }) => <Route size={22} color={color} />
        }}
      />
    </Tabs>
  )
}
