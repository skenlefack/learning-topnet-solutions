// ============================================================================
// Links the phone's notifications to the session: the background check runs
// while a learner is signed in, stops at sign-out, and a tapped notification
// opens its screen (course, certificates or the notification center)
// ============================================================================
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import {
  NOTIFICATIONS_SUPPORTED,
  setupNotifications,
  stopNotifications,
  syncBackgroundCheck,
  useNotificationPrefs,
} from '@/lib/notifications';
import { useSession } from '@/lib/session';

export function NotificationsBridge() {
  const { user, isLoading } = useSession();
  const prefs = useNotificationPrefs();
  const wasSignedIn = useRef(false);
  const account = prefs.data?.account;

  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED || isLoading) return;
    if (user) {
      wasSignedIn.current = true;
      if (account === undefined) return;
      void setupNotifications().then(() => syncBackgroundCheck(account));
    } else if (wasSignedIn.current) {
      wasSignedIn.current = false;
      void stopNotifications();
    }
  }, [user, isLoading, account]);

  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string') {
        router.push(url as Href);
        Notifications.clearLastNotificationResponse();
      }
    };
    // Launched by a tap while the app was closed
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);

  return null;
}
