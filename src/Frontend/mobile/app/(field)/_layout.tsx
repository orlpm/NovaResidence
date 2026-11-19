import React from 'react'
import { Tabs } from 'expo-router'
import { ClipboardCheck, CalendarClock, UserCheck } from 'lucide-react-native'
import { useTabScreenOptions } from '../../src/theme/useTabScreenOptions'

export default function FieldTabsLayout() {
  const screenOptions = useTabScreenOptions()
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Mis Tareas',
          tabBarIcon: ({ color }) => <ClipboardCheck size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="agenda"
        options={{
          title: 'Agenda',
          tabBarIcon: ({ color }) => <CalendarClock size={22} color={color} />
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Mi Turno',
          tabBarIcon: ({ color }) => <UserCheck size={22} color={color} />
        }}
      />
    </Tabs>
  )
}
