import React from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { UserCheck, LogOut } from 'lucide-react-native'
import { useAuthStore } from '../../src/stores/authStore'
import { ActionCard, BigButton, CondominiumHeaderBar } from '../../src/components/ui'
import { getRoleDisplayTitle } from '../../src/lib/roleRouting'
import { spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'

export default function FieldProfileScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const { user, logout } = useAuthStore()

  return (
    <View style={styles.root}>
      <CondominiumHeaderBar
        title="Mi Perfil de Campo"
        subtitle={getRoleDisplayTitle(user?.role)}
      />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
        <ActionCard
          title={`${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Personal Operativo'}
          subtitle={user?.email}
          badgeLabel={getRoleDisplayTitle(user?.role)}
          badgeTone="info"
          icon={<UserCheck size={24} color={colors.brand[600]} />}
        />

        <BigButton
          label="Cerrar sesión"
          variant="secondary"
          icon={<LogOut size={18} color={colors.text.primary} />}
          onPress={async () => {
            await logout()
            router.replace('/(auth)/login')
          }}
        />
      </ScrollView>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  root: { flex: 1, width: '100%', backgroundColor: colors.surface.background },
  content: { padding: spacing.xl, gap: spacing.md }
})
}
