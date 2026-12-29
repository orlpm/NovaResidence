import React, { useState } from 'react'
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Building2, ChevronDown, LogOut, CheckCircle2, UserRound } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'
import { useAuthStore } from '../../stores/authStore'
import { BottomSheet } from './BottomSheet'
import { ThemeToggle } from './ThemeToggle'

export interface CondominiumHeaderBarProps {
  title: string
  subtitle?: string
  dark?: boolean
}

export function CondominiumHeaderBar({ title, subtitle, dark = false }: CondominiumHeaderBarProps) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])
  const { width } = useWindowDimensions()
  const compact = width < 420

  const router = useRouter()
  const { user, condominiums, activeCondominiumId, setActiveCondominiumId, logout, residentInfo } =
    useAuthStore()
  const [sheetOpen, setSheetOpen] = useState(false)
  const canSwitchCondo = user?.role === 'admin' || user?.role === 'subadmin'

  const activeCondo =
    condominiums.find((c) => c.id === activeCondominiumId) || condominiums[0] || null

  const condoBaseName =
    activeCondo?.name ||
    (residentInfo?.buildingName ? `${residentInfo.buildingName}` : 'Residencial Pedregal Demo')

  const condoLabel = activeCondo?.buildingName
    ? `${condoBaseName} · ${activeCondo.buildingName}`
    : condoBaseName

  const handleLogout = async () => {
    await logout()
    router.replace('/(auth)/login')
  }

  return (
    <View style={[styles.container, dark && styles.containerDark]}>
      <View style={styles.leftCol}>
        <Pressable
          accessibilityRole={canSwitchCondo ? 'button' : 'text'}
          accessibilityLabel={canSwitchCondo ? 'Cambiar condominio' : condoLabel}
          disabled={!canSwitchCondo}
          onPress={() => {
            if (canSwitchCondo && condominiums.length > 0) setSheetOpen(true)
          }}
          style={[styles.condoPill, dark && styles.condoPillDark]}
        >
          <Building2 size={14} color={dark ? '#38bdf8' : colors.brand[600]} />
          <Text
            style={[styles.condoPillText, dark && styles.condoPillTextDark]}
            numberOfLines={1}
          >
            {condoLabel}
          </Text>
          {canSwitchCondo && condominiums.length > 1 ? (
            <ChevronDown size={14} color={dark ? '#94a3b8' : colors.text.secondary} />
          ) : null}
        </Pressable>
        <Text
          style={[styles.title, compact && styles.titleCompact, dark && styles.titleDark]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, dark && styles.subtitleDark]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.rightCol}>
        <ThemeToggle />
        <Pressable
          testID="open-account-button"
          nativeID="open-account-button"
          accessibilityRole="button"
          accessibilityLabel="Cuenta"
          onPress={() => router.push('/account')}
          style={[styles.logoutBtn, dark && styles.logoutBtnDark]}
        >
          <UserRound size={18} color={dark ? '#cbd5e1' : colors.text.secondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión"
          onPress={handleLogout}
          style={[styles.logoutBtn, dark && styles.logoutBtnDark]}
        >
          <LogOut size={18} color={dark ? '#cbd5e1' : colors.text.secondary} />
        </Pressable>
      </View>

      <BottomSheet
        visible={canSwitchCondo && sheetOpen}
        title="Seleccionar condominio"
        subtitle="Elige el condominio sobre el que deseas operar"
        onClose={() => setSheetOpen(false)}
      >
        {condominiums.map((condo) => {
          const isSelected = condo.id === activeCondominiumId
          return (
            <Pressable
              key={condo.id}
              onPress={async () => {
                await setActiveCondominiumId(condo.id)
                setSheetOpen(false)
              }}
              style={[styles.condoItem, isSelected && styles.condoItemActive]}
            >
              <View style={styles.condoItemText}>
                <Text style={styles.condoItemTitle}>{condo.name}</Text>
                <Text style={styles.condoItemSub}>
                  {condo.buildingName
                    ? `Alcance: ${condo.buildingName}`
                    : condo.address || `${condo.totalUnits} unidades`}
                </Text>
              </View>
              {isSelected ? <CheckCircle2 size={22} color={colors.brand[600]} /> : null}
            </Pressable>
          )
        })}
      </BottomSheet>
    </View>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border
  },
  containerDark: {
    backgroundColor: colors.surface.darkBg,
    borderBottomColor: colors.surface.darkBorder
  },
  leftCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: spacing.md
  },
  rightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  condoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: colors.brand[50],
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    gap: 5,
    marginBottom: 6
  },
  condoPillDark: {
    backgroundColor: colors.surface.darkCard
  },
  condoPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand[700],
    flexShrink: 1
  },
  condoPillTextDark: {
    color: '#38bdf8'
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.primary
  },
  titleCompact: {
    fontSize: 18
  },
  titleDark: {
    color: '#ffffff'
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.text.secondary,
    marginTop: 2
  },
  subtitleDark: {
    color: '#94a3b8'
  },
  logoutBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surface.elevated,
    alignItems: 'center',
    justifyContent: 'center'
  },
  logoutBtnDark: {
    backgroundColor: colors.surface.darkCard
  },
  condoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background
  },
  condoItemActive: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50]
  },
  condoItemText: {
    flex: 1,
    paddingRight: spacing.sm
  },
  condoItemTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text.primary
  },
  condoItemSub: {
    fontSize: 13,
    color: colors.text.secondary,
    marginTop: 2
  }
})
}
