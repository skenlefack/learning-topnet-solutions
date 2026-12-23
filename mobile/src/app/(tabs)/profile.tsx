// ============================================================================
// Profile: account, website links and sign out
// ============================================================================
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Award, Bell, ChevronRight, Globe, Lock, LogIn, LogOut, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Title } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SITE_URL } from '@/lib/api';
import { useSession } from '@/lib/session';

function Row({
  icon: IconCmp,
  label,
  onPress,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.backgroundElement : 'transparent' }]}>
      <IconCmp size={20} color={danger ? theme.danger : theme.tint} />
      <Text style={[styles.rowText, { color: danger ? theme.danger : theme.text }]}>{label}</Text>
      {!danger ? <ChevronRight size={18} color={theme.textMuted} /> : null}
    </Pressable>
  );
}

export default function ProfileScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useSession();

  const initials = user ? `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase() : '';

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingTop: insets.top + Spacing.three, padding: Spacing.three, gap: Spacing.four }}>
      <Title>Profil</Title>

      {user ? (
        <View style={[styles.card, styles.identity, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: theme.text }]}>
              {user.firstName} {user.lastName}
            </Text>
            <Text style={[styles.email, { color: theme.textSecondary }]}>{user.email}</Text>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border, padding: Spacing.four, gap: Spacing.three },
          ]}>
          <Text style={[styles.name, { color: theme.text }]}>Vous n’êtes pas connecté</Text>
          <Text style={[styles.email, { color: theme.textSecondary }]}>
            Connectez-vous pour suivre vos cours et votre progression.
          </Text>
          <Button label="Se connecter" icon={<LogIn size={18} color="#fff" />} onPress={() => router.push('/login')} />
        </View>
      )}

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Row
          icon={Globe}
          label="Ouvrir le site Topnet Academy"
          onPress={() => void WebBrowser.openBrowserAsync(SITE_URL)}
        />
        {user ? <Row icon={Award} label="Mes certificats" onPress={() => router.push('/certificates')} /> : null}
        {user ? <Row icon={Bell} label="Notifications" onPress={() => router.push('/notifications')} /> : null}
        <Row
          icon={ShieldCheck}
          label="Vérifier un certificat"
          onPress={() => void WebBrowser.openBrowserAsync(`${SITE_URL}/verify`)}
        />
        <Row
          icon={Lock}
          label="Confidentialité"
          onPress={() => void WebBrowser.openBrowserAsync(`${SITE_URL}/confidentialite`)}
        />
        {user ? <Row icon={LogOut} label="Se déconnecter" danger onPress={signOut} /> : null}
      </View>

      <Text style={[styles.version, { color: theme.textMuted }]}>Topnet Solutions Academy · version 1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Brand.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 20, fontWeight: '900' },
  name: { fontSize: 17, fontWeight: '800' },
  email: { fontSize: 14, marginTop: 2, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    minHeight: 54,
  },
  rowText: { flex: 1, fontSize: 15, fontWeight: '600' },
  version: { textAlign: 'center', fontSize: 12 },
});
