// ============================================================================
// Topnet Academy mobile — notifications, without any third-party push service
// The learner's data stays between the phone and our servers: no Firebase /
// Expo push. Three pieces, all local:
// - the notification center reads /learning/notifications (as the website);
// - a background check (Android WorkManager, about every hour) shows the new
//   ones as phone notifications, with the JWT kept by the session: it never
//   renews the sign-in itself, so it cannot race the app on the refresh token;
// - a study reminder, scheduled on the phone, fires when no lesson has been
//   opened for two days.
// ============================================================================
import { useMutation, useQuery } from '@tanstack/react-query';
import * as BackgroundTask from 'expo-background-task';
import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { apiData, api, isExpired, SESSION_STORAGE_KEY, SITE_URL } from '@/lib/api';
import { text, type LocalText } from '@/lib/content';
import { queryClient } from '@/lib/queries';

export const NOTIFICATIONS_SUPPORTED = Platform.OS !== 'web';

const CHECK_TASK = 'topnet-notifications-check';
const CHECK_EVERY_MINUTES = 60;
const REMINDER_AFTER_DAYS = 2;
const REMINDER_HOUR = 18;

// ---------------------------------------------------------------------------
// Notification center (server)
// ---------------------------------------------------------------------------

export interface AppNotification {
  id: string;
  type: string;
  title: LocalText;
  body: LocalText;
  data: { courseId?: string; certNumber?: string; orderRef?: string; sessionId?: string } | null;
  is_read: boolean;
  created_at: string;
}

/** Screen opened by a notification (null: nothing to open in the app) */
export function notificationTarget(n: Pick<AppNotification, 'type' | 'data'>): string | null {
  if (n.type === 'certification') return '/certificates';
  if (n.data?.courseId) return `/course/${n.data.courseId}`;
  return null;
}

export function useNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiData<AppNotification[]>('/learning/notifications', { params: { limit: 50 } }),
    enabled,
  });
}

export function useUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => (await apiData<{ count: number }>('/learning/notifications/unread-count')).count,
    enabled,
    refetchInterval: 120_000,
  });
}

function refreshCenter() {
  void queryClient.invalidateQueries({ queryKey: ['notifications'] });
}

export function useMarkRead() {
  return useMutation({
    mutationFn: (id: string) => api(`/learning/notifications/${id}/read`, { method: 'PUT' }),
    onSuccess: refreshCenter,
  });
}

export function useMarkAllRead() {
  return useMutation({
    mutationFn: () => api('/learning/notifications/read-all', { method: 'PUT' }),
    onSuccess: refreshCenter,
  });
}

// ---------------------------------------------------------------------------
// Settings kept on the phone
// ---------------------------------------------------------------------------

export interface NotificationPrefs {
  /** Phone notifications for the account's news (enrollment, certificate…) */
  account: boolean;
  /** Reminder after two days without studying */
  reminders: boolean;
  /** The learner closed the invitation to turn notifications on */
  askDismissed: boolean;
}

interface Stored extends NotificationPrefs {
  /** Newest notification already shown on the phone (ISO date) */
  lastSeen: string | null;
  reminderId: string | null;
}

const DEFAULTS: Stored = { account: true, reminders: true, askDismissed: false, lastSeen: null, reminderId: null };
const stateFile = () => new File(Paths.document, 'notifications.json');

async function readState(): Promise<Stored> {
  if (!NOTIFICATIONS_SUPPORTED) return DEFAULTS;
  try {
    const file = stateFile();
    return file.exists ? { ...DEFAULTS, ...(JSON.parse(await file.text()) as Partial<Stored>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

async function writeState(change: Partial<Stored>): Promise<Stored> {
  const next = { ...(await readState()), ...change };
  if (!NOTIFICATIONS_SUPPORTED) return next;
  const file = stateFile();
  file.create({ intermediates: true, overwrite: true });
  await file.write(JSON.stringify(next));
  return next;
}

export function useNotificationPrefs() {
  return useQuery({ queryKey: ['notification-prefs'], queryFn: readState, enabled: NOTIFICATIONS_SUPPORTED });
}

export async function savePrefs(change: Partial<NotificationPrefs>) {
  const next = await writeState(change);
  if (change.reminders === false) await cancelStudyReminder();
  if (change.account !== undefined) await syncBackgroundCheck(next.account);
  void queryClient.invalidateQueries({ queryKey: ['notification-prefs'] });
}

// ---------------------------------------------------------------------------
// Permission and channels
// ---------------------------------------------------------------------------

/** Shows notifications while the app is open too, and creates the Android channels */
export async function setupNotifications() {
  if (!NOTIFICATIONS_SUPPORTED) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('account', {
      name: 'Activité du compte',
      description: 'Inscriptions, cours terminés, certificats',
      importance: AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Rappels d’étude',
      description: 'Un rappel quand vous n’avez pas étudié depuis deux jours',
      importance: AndroidImportance.DEFAULT,
    });
  }
}

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function permissionState(): Promise<PermissionState> {
  if (!NOTIFICATIONS_SUPPORTED) return 'denied';
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

export function usePermission() {
  return useQuery({
    queryKey: ['notification-permission'],
    queryFn: permissionState,
    enabled: NOTIFICATIONS_SUPPORTED,
  });
}

/** Asks the system; once granted, the background check starts */
export async function requestPermission(): Promise<PermissionState> {
  if (!NOTIFICATIONS_SUPPORTED) return 'denied';
  await setupNotifications();
  const { status } = await Notifications.requestPermissionsAsync();
  const state: PermissionState = status === 'granted' ? 'granted' : 'denied';
  if (state === 'granted') await syncBackgroundCheck((await readState()).account);
  void queryClient.invalidateQueries({ queryKey: ['notification-permission'] });
  return state;
}

// ---------------------------------------------------------------------------
// Study reminder
// ---------------------------------------------------------------------------

async function cancelStudyReminder() {
  const { reminderId } = await readState();
  if (reminderId) await Notifications.cancelScheduledNotificationAsync(reminderId).catch(() => {});
  await writeState({ reminderId: null });
}

/** Called when a lesson opens: moves the reminder two days later, at 18:00 */
export async function scheduleStudyReminder(course: { id: string; title: LocalText }) {
  if (!NOTIFICATIONS_SUPPORTED) return;
  try {
    const state = await readState();
    if (!state.reminders || (await permissionState()) !== 'granted') return;
    if (state.reminderId) await Notifications.cancelScheduledNotificationAsync(state.reminderId).catch(() => {});
    const date = new Date();
    date.setDate(date.getDate() + REMINDER_AFTER_DAYS);
    date.setHours(REMINDER_HOUR, 0, 0, 0);
    const reminderId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Votre cours vous attend',
        body: `Reprenez « ${text(course.title)} » là où vous vous êtes arrêté : quelques minutes suffisent.`,
        data: { url: `/course/${course.id}` },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'reminders' },
    });
    await writeState({ reminderId });
  } catch {
    // A reminder that cannot be scheduled must never block the lesson
  }
}

// ---------------------------------------------------------------------------
// Background check of the account's news
// ---------------------------------------------------------------------------

/**
 * Shows the notifications received since the last check. The first check only
 * remembers where the list stands (no burst of old news after installing).
 */
export async function checkNewNotifications(): Promise<number> {
  const state = await readState();
  if (!state.account || (await permissionState()) !== 'granted') return 0;
  const raw = await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
  const token = raw ? (JSON.parse(raw) as { token?: string }).token : null;
  if (!token || isExpired(token)) return 0;

  const res = await fetch(`${SITE_URL}/api/learning/notifications?unreadOnly=true&limit=10`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return 0;
  const list = ((await res.json()) as { data?: AppNotification[] }).data ?? [];
  const newest = list.reduce<string | null>((max, n) => (!max || n.created_at > max ? n.created_at : max), null);

  if (!state.lastSeen) {
    await writeState({ lastSeen: newest ?? new Date().toISOString() });
    return 0;
  }
  const fresh = list.filter((n) => n.created_at > state.lastSeen!).slice(0, 3);
  for (const n of fresh) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: text(n.title),
        body: text(n.body),
        data: { url: notificationTarget(n) ?? '/notifications' },
      },
      trigger: { channelId: 'account' },
    });
  }
  if (newest && newest > state.lastSeen) await writeState({ lastSeen: newest });
  return fresh.length;
}

/** The center is open: what it lists is not news for the phone any more */
export async function markSeen(list: AppNotification[]) {
  const newest = list.reduce<string | null>((max, n) => (!max || n.created_at > max ? n.created_at : max), null);
  const { lastSeen } = await readState();
  if (newest && (!lastSeen || newest > lastSeen)) await writeState({ lastSeen: newest });
}

if (NOTIFICATIONS_SUPPORTED) {
  // Defined at load, so that Android can run it with the app closed
  TaskManager.defineTask(CHECK_TASK, async () => {
    try {
      await checkNewNotifications();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/** Starts or stops the background check (signed in, allowed and wanted) */
export async function syncBackgroundCheck(wanted: boolean) {
  if (!NOTIFICATIONS_SUPPORTED) return;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(CHECK_TASK);
    const on = wanted && (await permissionState()) === 'granted';
    if (on && !registered) {
      await BackgroundTask.registerTaskAsync(CHECK_TASK, { minimumInterval: CHECK_EVERY_MINUTES });
    } else if (!on && registered) {
      await BackgroundTask.unregisterTaskAsync(CHECK_TASK);
    }
  } catch {
    // Background work restricted on this phone: the center still works
  }
}

/** Signed out: nothing more is checked nor reminded for this account */
export async function stopNotifications() {
  if (!NOTIFICATIONS_SUPPORTED) return;
  await syncBackgroundCheck(false);
  await cancelStudyReminder();
  await writeState({ lastSeen: null });
}
