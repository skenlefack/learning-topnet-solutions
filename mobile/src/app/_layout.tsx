// ============================================================================
// Topnet Academy mobile — root: session, data cache, theme and the stack that
// holds the tabs and the detail screens
// ============================================================================
import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { NotificationsBridge } from '@/components/notifications-bridge';
import { OfflineSync } from '@/components/offline-sync';
import { Brand } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { queryClient } from '@/lib/queries';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();

function SplashController() {
  const { isLoading } = useSession();
  if (!isLoading) SplashScreen.hide();
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: Brand.blue } };

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={theme}>
          <SplashController />
          <OfflineSync />
          <NotificationsBridge />
          <StatusBar style="auto" />
          <Stack
            screenOptions={{
              headerBackButtonDisplayMode: 'minimal',
              headerTintColor: scheme === 'dark' ? '#B9B3FF' : Brand.blue,
            }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Accueil' }} />
            <Stack.Screen name="course/[id]" options={{ title: '' }} />
            <Stack.Screen name="path/[slug]" options={{ title: '' }} />
            <Stack.Screen name="category/[slug]" options={{ title: '' }} />
            <Stack.Screen name="lesson/[id]" options={{ title: '' }} />
            <Stack.Screen name="exam/[pathId]" options={{ title: 'Examen final', gestureEnabled: false }} />
            <Stack.Screen name="certificates" options={{ title: 'Mes certificats' }} />
            <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
            <Stack.Screen name="skills/[code]" options={{ title: '' }} />
            <Stack.Screen name="skills/history" options={{ title: 'Mes résultats' }} />
            <Stack.Screen name="skills/result/[id]" options={{ title: 'Résultat' }} />
            <Stack.Screen name="skill-test" options={{ title: 'Test', gestureEnabled: false }} />
            <Stack.Screen name="login" options={{ presentation: 'modal', title: 'Connexion' }} />
          </Stack>
        </ThemeProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
