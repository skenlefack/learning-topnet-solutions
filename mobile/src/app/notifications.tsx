// ============================================================================
// Notification center: the account's news (same list as the website's bell)
// and, on the phone, the choice of what it may show outside the app
// ============================================================================
import { router, Stack, type Href } from 'expo-router';
import {
  Award,
  Bell,
  BellOff,
  BookOpen,
  CheckCheck,
  PartyPopper,
  Radio,
  Receipt,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { text } from '@/lib/content';
import {
  markSeen,
  NOTIFICATIONS_SUPPORTED,
  notificationTarget,
  requestPermission,
  savePrefs,
  useMarkAllRead,
  useMarkRead,
  useNotificationPrefs,
  useNotifications,
  usePermission,
  type AppNotification,
} from '@/lib/notifications';
import { useSession } from '@/lib/session';

const ICONS: Record<string, LucideIcon> = {
  enrollment: BookOpen,
  course_completed: PartyPopper,
  certification: Award,
  live_started: Radio,
  order: Receipt,
};

function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `il y a ${days} j`;
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export default function NotificationsScreen() {
  const theme = useTheme();
  const { user } = useSession();
  const list = useNotifications(!!user);
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();

  useEffect(() => {
    if (list.data) void markSeen(list.data);
  }, [list.data]);

  if (!user) {
    return (
      <EmptyState
        title="Connectez-vous"
        message="Vos notifications apparaissent ici une fois connecté."
        action={<Button label="Se connecter" onPress={() => router.push('/login')} />}
      />
    );
  }

  const unread = list.data?.filter((n) => !n.is_read).length ?? 0;
  const open = (n: AppNotification) => {
    if (!n.is_read) markRead.mutate(n.id);
    const target = notificationTarget(n);
    if (target) router.push(target as Href);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Notifications',
          headerRight: () =>
            unread > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tout marquer comme lu"
                hitSlop={10}
                onPress={() => markAll.mutate()}>
                <CheckCheck size={22} color={theme.tint} />
              </Pressable>
            ) : null,
        }}
      />
      <FlatList
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six }}
        data={list.data ?? []}
        keyExtractor={(n) => n.id}
        refreshControl={
          <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={theme.tint} />
        }
        ListHeaderComponent={NOTIFICATIONS_SUPPORTED ? <PhoneSettings /> : undefined}
        ListEmptyComponent={
          list.isPending ? (
            <Loading />
          ) : list.error ? (
            <EmptyState title="Notifications indisponibles" message={list.error.message} />
          ) : (
            <EmptyState
              title="Aucune notification"
              message="Inscriptions, cours terminés et certificats s’afficheront ici."
            />
          )
        }
        renderItem={({ item }) => {
          const IconCmp = ICONS[item.type] ?? Bell;
          return (
            <Pressable
              onPress={() => open(item)}
              style={({ pressed }) => [
                styles.item,
                {
                  backgroundColor: pressed ? theme.backgroundElement : theme.card,
                  borderColor: item.is_read ? theme.border : theme.tint,
                },
              ]}>
              <View style={[styles.iconBox, { backgroundColor: `${Brand.blue}14` }]}>
                <IconCmp size={20} color={theme.tint} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>{text(item.title)}</Text>
                {text(item.body) ? (
                  <Text style={[styles.itemBody, { color: theme.textSecondary }]}>{text(item.body)}</Text>
                ) : null}
                <Text style={[styles.itemDate, { color: theme.textMuted }]}>{ago(item.created_at)}</Text>
              </View>
              {!item.is_read ? <View style={[styles.dot, { backgroundColor: Brand.blue }]} /> : null}
            </Pressable>
          );
        }}
      />
    </>
  );
}

/** What the phone may show outside the app */
function PhoneSettings() {
  const theme = useTheme();
  const permission = usePermission();
  const prefs = useNotificationPrefs();

  if (permission.isPending || prefs.isPending) return null;

  if (permission.data !== 'granted') {
    const denied = permission.data === 'denied';
    return (
      <View style={[styles.settings, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.settingsHead}>
          <BellOff size={20} color={theme.textSecondary} />
          <Text style={[styles.settingsTitle, { color: theme.text }]}>Notifications du téléphone désactivées</Text>
        </View>
        <Text style={[styles.itemBody, { color: theme.textSecondary }]}>
          {denied
            ? 'Autorisez les notifications de Topnet Academy dans les réglages du téléphone pour recevoir vos rappels d’étude et vos certificats.'
            : 'Recevez un rappel quand vous n’avez pas étudié depuis deux jours, et vos nouvelles (certificat, cours terminé) même application fermée.'}
        </Text>
        <Button
          label={denied ? 'Ouvrir les réglages' : 'Activer les notifications'}
          icon={<Bell size={18} color="#fff" />}
          onPress={() => void (denied ? Linking.openSettings() : requestPermission())}
        />
      </View>
    );
  }

  return (
    <View style={[styles.settings, { backgroundColor: theme.card, borderColor: theme.border, gap: 0 }]}>
      <Toggle
        label="Activité du compte"
        hint="Inscription, cours terminé, certificat"
        value={!!prefs.data?.account}
        onChange={(account) => void savePrefs({ account })}
      />
      <View style={[styles.separator, { backgroundColor: theme.border }]} />
      <Toggle
        label="Rappels d’étude"
        hint="Après deux jours sans ouvrir de leçon, à 18 h"
        value={!!prefs.data?.reminders}
        onChange={(reminders) => void savePrefs({ reminders })}
      />
    </View>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.itemTitle, { color: theme.text }]}>{label}</Text>
        <Text style={[styles.itemDate, { color: theme.textSecondary }]}>{hint}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: Brand.blue }}
        thumbColor="#fff"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontSize: 15, fontWeight: '800' },
  itemBody: { fontSize: 14, lineHeight: 20 },
  itemDate: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  settings: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  settingsHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  settingsTitle: { flex: 1, fontSize: 15, fontWeight: '800' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  separator: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.one },
});
