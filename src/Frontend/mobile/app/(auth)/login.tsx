import React, { useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { useRouter } from 'expo-router'
import { Building2, Sparkles, Server, Lock, Mail } from 'lucide-react-native'
import { useAuthStore } from '../../src/stores/authStore'
import { BigButton, BottomSheet, StatusBadge, ThemeToggle } from '../../src/components/ui'
import { getHomeRouteForRole } from '../../src/lib/roleRouting'
import { radius, spacing, useThemeColors, type AppColors } from '../../src/theme/tokens'

interface DemoAccount {
  email: string
  label: string
  subtitle: string
  badge: string
  tone: 'success' | 'info' | 'warning' | 'neutral'
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: 'resident@novaresidence.com',
    label: 'Javier Morales · Depto A-101',
    subtitle: 'Propietario al corriente',
    badge: 'Residente',
    tone: 'success'
  },
  {
    email: 'resident2@novaresidence.com',
    label: 'Carla Méndez · Depto A-102',
    subtitle: 'Propietaria con saldo pendiente',
    badge: 'Residente (Con adeudo)',
    tone: 'warning'
  },
  {
    email: 'tenant@novaresidence.com',
    label: 'Luis Ortega · Depto A-201',
    subtitle: 'Inquilino registrado',
    badge: 'Inquilino',
    tone: 'success'
  },
  {
    email: 'security@novaresidence.com',
    label: 'Caseta de Vigilancia',
    subtitle: 'Escáner QR, Paquetería, Rondas y Accesos',
    badge: 'Vigilancia',
    tone: 'info'
  },
  {
    email: 'maintenance@novaresidence.com',
    label: 'Mantenimiento de Campo',
    subtitle: 'Mis tareas de hoy y cierre con evidencia',
    badge: 'Mantenimiento',
    tone: 'warning'
  },
  {
    email: 'cleaning@novaresidence.com',
    label: 'Personal de Limpieza',
    subtitle: 'Incidencias de áreas comunes y limpieza',
    badge: 'Limpieza',
    tone: 'info'
  },
  {
    email: 'provider@novaresidence.com',
    label: 'Proveedor Externo',
    subtitle: 'Órdenes asignadas y agenda de citas',
    badge: 'Proveedor',
    tone: 'neutral'
  },
  {
    email: 'admin@novaresidence.com',
    label: 'Administrador del Condominio',
    subtitle: 'Admin de Bolsillo: Aprobaciones en 1 toque',
    badge: 'Admin',
    tone: 'info'
  },
  {
    email: 'subadmin@novaresidence.com',
    label: 'Sub-Administrador',
    subtitle: 'Admin de Bolsillo filtrado por permisos',
    badge: 'SubAdmin',
    tone: 'info'
  },
  {
    email: 'accountant@novaresidence.com',
    label: 'Contador',
    subtitle: 'Redirige a aviso amable de consola PC',
    badge: 'Consola PC',
    tone: 'neutral'
  },
  {
    email: 'superadmin@novaresidence.com',
    label: 'SuperAdmin',
    subtitle: 'Redirige a aviso amable de consola PC',
    badge: 'Consola PC',
    tone: 'neutral'
  },
  ...(__DEV__
    ? [
        {
          email: 'e2e-borrar@novaresidence.com',
          label: 'Cuenta para borrar',
          subtitle: 'La prueba E2E la crea y la elimina',
          badge: 'Prueba',
          tone: 'neutral' as const
        }
      ]
    : [])
]

export default function LoginScreen() {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const router = useRouter()
  const { login, apiEnvironment, apiBaseUrl, setApiEnvironment } = useAuthStore()

  const [email, setEmail] = useState('resident@novaresidence.com')
  const [password, setPassword] = useState('Pass123.')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [demoSheetOpen, setDemoSheetOpen] = useState(false)

  const handleLogin = async (targetEmail = email, targetPassword = password) => {
    if (!targetEmail.trim() || !targetPassword) {
      setErrorMessage('Ingresa tu correo electrónico y contraseña.')
      return
    }

    setErrorMessage(null)
    setLoading(true)
    try {
      const loggedUser = await login(targetEmail.trim(), targetPassword)
      router.replace(getHomeRouteForRole(loggedUser.role))
    } catch (err: any) {
      setErrorMessage(err?.message || 'No se pudo iniciar sesión.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      <ScrollView
        style={styles.fill} contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.themeRow}>
          <ThemeToggle />
        </View>
        <View style={styles.brandHeader}>
          <View style={styles.logoCircle}>
            <Building2 size={34} color="#ffffff" />
          </View>
          <Text style={styles.brandName}>DomusCond</Text>
          <Text style={styles.brandTagline}>
            Tu condominio en la palma de tu mano
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Iniciar sesión</Text>
          <Text style={styles.cardSubtitle}>
            Ingresa con tu cuenta de residente, caseta, campo o administración.
          </Text>

          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Correo electrónico</Text>
            <View style={styles.inputRow}>
              <Mail size={18} color={colors.text.muted} />
              <TextInput
                testID="login-email-input"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="tucorreo@ejemplo.com"
                placeholderTextColor={colors.text.muted}
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Contraseña</Text>
              <Pressable onPress={() => router.push('/(auth)/forgot-password')}>
                <Text style={styles.forgotLink}>¿Olvidaste tu contraseña?</Text>
              </Pressable>
            </View>
            <View style={styles.inputRow}>
              <Lock size={18} color={colors.text.muted} />
              <TextInput
                testID="login-password-input"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={colors.text.muted}
                style={styles.input}
              />
            </View>
          </View>

          <BigButton
            testID="login-submit-button"
            label="Entrar a DomusCond"
            loading={loading}
            onPress={() => handleLogin()}
          />

          <BigButton
            testID="open-demo-accounts-button"
            label="Entrar con Cuenta Demo (1 toque)"
            sublabel="Residencial Pedregal Demo · Todos los roles"
            variant="secondary"
            icon={<Sparkles size={18} color={colors.brand[600]} />}
            onPress={() => setDemoSheetOpen(true)}
          />
        </View>

        <View style={styles.envCard}>
          <View style={styles.envTopRow}>
            <Server size={15} color={colors.text.secondary} />
            <Text style={styles.envTitle}>Entorno de API</Text>
          </View>
          <View style={styles.envSwitchRow}>
            <Pressable
              onPress={() => setApiEnvironment('local')}
              style={[
                styles.envChip,
                apiEnvironment === 'local' && styles.envChipActive
              ]}
            >
              <Text
                style={[
                  styles.envChipText,
                  apiEnvironment === 'local' && styles.envChipTextActive
                ]}
              >
                Local (:5001)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setApiEnvironment('azure')}
              style={[
                styles.envChip,
                apiEnvironment === 'azure' && styles.envChipActive
              ]}
            >
              <Text
                style={[
                  styles.envChipText,
                  apiEnvironment === 'azure' && styles.envChipTextActive
                ]}
              >
                Azure Cloud (F1)
              </Text>
            </Pressable>
          </View>
          <Pressable testID="login-privacy" onPress={() => router.push('/privacy')}>
            <Text style={styles.forgotLink}>Aviso de privacidad</Text>
          </Pressable>
          <Text style={styles.envUrlText} numberOfLines={1}>
            {apiBaseUrl}
          </Text>
        </View>
      </ScrollView>

      <BottomSheet
        visible={demoSheetOpen}
        title="Cuentas Demo · Residencial Pedregal"
        subtitle="Toca cualquier rol para iniciar sesión automáticamente"
        onClose={() => setDemoSheetOpen(false)}
      >
        {DEMO_ACCOUNTS.map((item) => (
          <Pressable
            key={item.email}
            testID={`demo-account-${item.email}`}
            onPress={() => {
              setEmail(item.email)
              setPassword('Pass123.')
              setDemoSheetOpen(false)
              handleLogin(item.email, 'Pass123.')
            }}
            style={styles.demoItem}
          >
            <View style={styles.demoItemInfo}>
              <View style={styles.demoItemHeader}>
                <Text style={styles.demoItemTitle}>{item.label}</Text>
                <StatusBadge label={item.badge} tone={item.tone} size="sm" />
              </View>
              <Text style={styles.demoItemSubtitle}>{item.subtitle}</Text>
              <Text style={styles.demoItemEmail}>{item.email}</Text>
            </View>
          </Pressable>
        ))}
      </BottomSheet>
    </KeyboardAvoidingView>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  root: {
    flex: 1, width: '100%',
    backgroundColor: colors.surface.background
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    justifyContent: 'center',
    gap: spacing.xl
  },
  themeRow: {
    alignItems: 'flex-end'
  },
  brandHeader: {
    alignItems: 'center',
    gap: spacing.xs
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
    shadowColor: colors.brand[600],
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4
  },
  brandName: {
    fontSize: 28,
    fontWeight: '900',
    color: colors.text.primary,
    letterSpacing: -0.5
  },
  brandTagline: {
    fontSize: 14,
    color: colors.text.secondary,
    fontWeight: '500'
  },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.lg,
    shadowColor: '#0f172a',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text.primary
  },
  cardSubtitle: {
    fontSize: 13,
    color: colors.text.secondary,
    marginTop: -8,
    lineHeight: 19
  },
  errorBanner: {
    backgroundColor: colors.danger.bg,
    borderWidth: 1,
    borderColor: colors.danger.border,
    borderRadius: radius.md,
    padding: spacing.md
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger.text
  },
  fieldGroup: {
    gap: spacing.xs
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.primary
  },
  forgotLink: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.brand[600]
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.background,
    borderWidth: 1.5,
    borderColor: colors.surface.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 54,
    gap: spacing.sm
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.text.primary,
    paddingVertical: spacing.sm
  },
  envCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.sm
  },
  envTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  envTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.secondary
  },
  envSwitchRow: {
    flexDirection: 'row',
    gap: spacing.sm
  },
  envChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surface.elevated,
    alignItems: 'center'
  },
  envChipActive: {
    backgroundColor: colors.brand[600]
  },
  envChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text.secondary
  },
  envChipTextActive: {
    color: '#ffffff'
  },
  envUrlText: {
    fontSize: 11,
    color: colors.text.muted,
    textAlign: 'center'
  },
  demoItem: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.background
  },
  demoItemInfo: {
    gap: 3
  },
  demoItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm
  },
  demoItemTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text.primary,
    flex: 1
  },
  demoItemSubtitle: {
    fontSize: 13,
    color: colors.text.secondary
  },
  demoItemEmail: {
    fontSize: 12,
    color: colors.brand[600],
    fontWeight: '600'
  }
})
}
