import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../context/AuthContext';
import { AppProvider, useApp } from '../context/AppContext';
import { LifecycleProvider } from '../context/LifecycleContext';
import { PerformanceProvider } from '../context/PerformanceContext';
import { NotificationProvider } from '../context/NotificationContext';
import { LocationProvider } from '../context/LocationContext';
import { SensorProvider } from '../context/SensorContext';
import { NotificationBanner } from '../components/NotificationBanner';

function ThemedStatusBar() {
  const { themeMode } = useApp();
  return <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PerformanceProvider>
        <AuthProvider>
          <AppProvider>
            <LifecycleProvider>
              <NotificationProvider>
                <LocationProvider>
                  <SensorProvider>
                    <ThemedStatusBar />
                    <NotificationBanner />
                    <Stack screenOptions={{ headerShown: false }}>
                      <Stack.Screen name="index" options={{ headerShown: false }} />
                      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
                      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                      <Stack.Screen name="notifications" options={{ headerShown: false }} />
                      <Stack.Screen name="location" options={{ headerShown: false }} />
                      <Stack.Screen name="lifecycle" options={{ headerShown: false }} />
                      <Stack.Screen name="performance" options={{ headerShown: false }} />
                      <Stack.Screen name="announcement/[id]" options={{ headerShown: false }} />
                    </Stack>
                  </SensorProvider>
                </LocationProvider>
              </NotificationProvider>
            </LifecycleProvider>
          </AppProvider>
        </AuthProvider>
      </PerformanceProvider>
    </SafeAreaProvider>
  );
}
