import React from 'react'
import { Tabs } from 'expo-router'
import { CheckSquare, Wrench, Megaphone, Search, UserCheck, Route } from 'lucide-react-native'
import { PERMISSIONS } from '@novaresidence/shared'
import { useTabScreenOptions } from '../../src/theme/useTabScreenOptions'
import { useAuthStore } from '../../src/stores/authStore'

export default function AdminTabsLayout() {
  const screenOptions = useTabScreenOptions()
  const canManageVisitors = useAuthStore((state) => state.hasPermission(PERMISSIONS.SECURITY_MANAGE_VISITORS))
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Por Aprobar',
          tabBarIcon: ({ color }) => <CheckSquare size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="incidents"
        options={{
          title: 'Incidencias',
          tabBarIcon: ({ color }) => <Wrench size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="announcements"
        options={{
          title: 'Avisos',
          tabBarIcon: ({ color }) => <Megaphone size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="directory"
        options={{
          title: 'Buscador',
          tabBarIcon: ({ color }) => <Search size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="visits"
        options={{
          title: 'Visitas',
          href: canManageVisitors ? undefined : null,
          tabBarIcon: ({ color }) => <UserCheck size={22} color={color} />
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
