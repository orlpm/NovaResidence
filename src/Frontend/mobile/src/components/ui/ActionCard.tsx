import React from 'react'
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native'
import { radius, spacing, useThemeColors, type AppColors } from '../../theme/tokens'
import { StatusBadge, StatusTone } from './StatusBadge'
import { BigButton, BigButtonVariant } from './BigButton'
import { haptics } from '../../lib/haptics'

export interface ActionCardProps {
  title: string
  subtitle?: string | null
  meta?: string | null
  amountOrDate?: string | null
  badgeLabel?: string
  badgeTone?: StatusTone
  icon?: React.ReactNode
  actionLabel?: string
  actionVariant?: BigButtonVariant
  onActionPress?: () => void
  actionLoading?: boolean
  secondaryActionLabel?: string
  onSecondaryActionPress?: () => void
  onPress?: () => void
  children?: React.ReactNode
  style?: ViewStyle
  testID?: string
  actionTestID?: string
}

export function ActionCard({
  title,
  subtitle,
  meta,
  amountOrDate,
  badgeLabel,
  badgeTone = 'neutral',
  icon,
  actionLabel,
  actionVariant = 'primary',
  onActionPress,
  actionLoading = false,
  secondaryActionLabel,
  onSecondaryActionPress,
  onPress,
  children,
  style,
  testID,
  actionTestID
}: ActionCardProps) {
  const colors = useThemeColors()
  const styles = React.useMemo(() => createStyles(colors), [colors])

  const Container = onPress ? Pressable : View

  return (
    <Container
      testID={testID}
      onPress={
        onPress
          ? () => {
              haptics.light()
              onPress()
            }
          : undefined
      }
      style={[styles.card, style]}
    >
      <View style={styles.topRow}>
        {icon ? <View style={styles.iconBox}>{icon}</View> : null}
        <View style={styles.headerTextCol}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={3}>
              {title}
            </Text>
            {badgeLabel ? <StatusBadge label={badgeLabel} tone={badgeTone} size="sm" /> : null}
          </View>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {meta || amountOrDate ? (
        <View style={styles.metaRow}>
          {meta ? (
            <Text style={styles.metaText} numberOfLines={1}>
              {meta}
            </Text>
          ) : (
            <View />
          )}
          {amountOrDate ? <Text style={styles.amountText}>{amountOrDate}</Text> : null}
        </View>
      ) : null}

      {children ? <View style={styles.childrenWrap}>{children}</View> : null}

      {(actionLabel && onActionPress) || (secondaryActionLabel && onSecondaryActionPress) ? (
        <View style={styles.actionsRow}>
          {secondaryActionLabel && onSecondaryActionPress ? (
            <View style={styles.actionFlex}>
              <BigButton
                label={secondaryActionLabel}
                variant="secondary"
                onPress={onSecondaryActionPress}
              />
            </View>
          ) : null}
          {actionLabel && onActionPress ? (
            <View style={styles.actionFlex}>
              <BigButton
                testID={actionTestID}
                label={actionLabel}
                variant={actionVariant}
                loading={actionLoading}
                onPress={onActionPress}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </Container>
  )
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fill: { flex: 1, width: '100%' },
  card: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'stretch',
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    gap: spacing.md
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center'
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 4
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs
  },
  title: {
    flexGrow: 1,
    flexBasis: '100%',
    fontSize: 16,
    fontWeight: '700',
    color: colors.text.primary
  },
  subtitle: {
    fontSize: 14,
    color: colors.text.secondary,
    lineHeight: 20
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.surface.elevated
  },
  metaText: {
    fontSize: 13,
    color: colors.text.muted,
    flex: 1
  },
  amountText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text.primary
  },
  childrenWrap: {
    marginTop: spacing.xs
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs
  },
  actionFlex: {
    flex: 1
  }
})
}
