// ============================================================================
// Topnet Academy mobile — small shared building blocks
// ============================================================================
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return <Text style={[styles.title, { color: theme.text }, style]}>{children}</Text>;
}

export function Body({
  children,
  style,
  muted,
  lines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  muted?: boolean;
  lines?: number;
}) {
  const theme = useTheme();
  return (
    <Text numberOfLines={lines} style={[styles.body, { color: muted ? theme.textSecondary : theme.text }, style]}>
      {children}
    </Text>
  );
}

export function SectionHeader({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={[styles.eyebrow, { color: theme.tint }]}>{eyebrow}</Text> : null}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
      </View>
      {action}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
  accessibilityLabel,
  iconAfter,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'success' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** For a button showing only an icon */
  accessibilityLabel?: string;
  /** Icon after the label (an arrow to go forward) */
  iconAfter?: boolean;
}) {
  const theme = useTheme();
  const bg = variant === 'primary' ? Brand.blue : variant === 'success' ? Brand.green : 'transparent';
  const fg = variant === 'ghost' ? theme.tint : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'ghost' && { borderWidth: 1, borderColor: theme.border },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {iconAfter ? null : icon}
          {label ? <Text style={[styles.buttonText, { color: fg }]}>{label}</Text> : null}
          {iconAfter ? icon : null}
        </>
      )}
    </Pressable>
  );
}

export function Loading() {
  const theme = useTheme();
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={theme.tint} />
    </View>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.center, { paddingHorizontal: Spacing.four }]}>
      <Text style={[styles.sectionTitle, { color: theme.text, textAlign: 'center' }]}>{title}</Text>
      {message ? (
        <Text style={[styles.body, { color: theme.textSecondary, textAlign: 'center', marginTop: Spacing.two }]}>
          {message}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: Spacing.three }}>{action}</View> : null}
    </View>
  );
}

export function Chip({ label, color }: { label: string; color?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.backgroundElement }]}>
      <Text style={[styles.chipText, { color: color ?? theme.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '900', lineHeight: 32 },
  body: { fontSize: 15, lineHeight: 22 },
  eyebrow: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.three,
    gap: Spacing.two,
  },
  sectionTitle: { fontSize: 20, fontWeight: '800' },
  button: {
    minHeight: 48,
    borderRadius: Radius.sm + 4,
    paddingHorizontal: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.six },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.sm },
  chipText: { fontSize: 12, fontWeight: '600' },
});
