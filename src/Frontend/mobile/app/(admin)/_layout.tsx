import React from 'react'
import { Tabs } from 'expo-router'
import { CheckSquare, Wrench, Megaphone, Search } from 'lucide-react-native'
import { useTabScreenOptions } from '../../src/theme/useTabScreenOptions'

export default function AdminTabsLayout() {
  const screenOptions = useTabScreenOptions()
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
    </Tabs>
  )
}
