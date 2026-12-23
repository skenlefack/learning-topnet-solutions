// ============================================================================
// Sends the lessons completed offline once the network is back: at launch,
// when the app returns to the foreground, and every minute while some wait
// ============================================================================
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { flushPending, OFFLINE_SUPPORTED, pendingCount } from '@/lib/offline';
import { queryClient } from '@/lib/queries';
import { useSession } from '@/lib/session';

const RETRY_MS = 60_000;

export function OfflineSync() {
  const { user } = useSession();

  useEffect(() => {
    if (!OFFLINE_SUPPORTED || !user) return;
    let running = false;
    const sync = async () => {
      if (running || (await pendingCount()) === 0) return;
      running = true;
      try {
        if ((await flushPending()) > 0) {
          void queryClient.invalidateQueries({ queryKey: ['course-progress'] });
          void queryClient.invalidateQueries({ queryKey: ['enrollments'] });
          void queryClient.invalidateQueries({ queryKey: ['lesson'] });
        }
      } finally {
        running = false;
      }
    };
    void sync();
    const timer = setInterval(() => void sync(), RETRY_MS);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && void sync());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [user]);

  return null;
}
