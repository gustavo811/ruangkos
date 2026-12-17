import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LifecycleLogItem, LifecycleStateLabel } from '../types';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';

const LIFECYCLE_LOGS_KEY = '@ruangkos_lifecycle_logs_v1';
const LIFECYCLE_SNAPSHOT_KEY = '@ruangkos_lifecycle_snapshot_v1';

export interface LifecycleSnapshot {
  savedAt: string;
  lastState: string;
  userName?: string;
  themeMode?: string;
}

interface LifecycleContextType {
  currentAppState: LifecycleStateLabel;
  previousAppState: LifecycleStateLabel | null;
  isListenerEnabled: boolean;
  listenerAttachCount: number;
  listenerCleanupCount: number;
  backgroundCount: number;
  foregroundReturnCount: number;
  lastBackgroundAt: string | null;
  lastForegroundAt: string | null;
  lastSnapshot: LifecycleSnapshot | null;
  lifecycleLogs: LifecycleLogItem[];

  setListenerEnabled: (enabled: boolean) => void;
  simulateAppStateChange: (nextState: 'active' | 'inactive' | 'background') => void;
  clearLifecycleLogs: () => Promise<void>;
}

const LifecycleContext = createContext<LifecycleContextType | undefined>(undefined);

function normalizeState(status: AppStateStatus | string | null | undefined): LifecycleStateLabel {
  if (status === 'active' || status === 'inactive' || status === 'background') {
    return status;
  }
  if (status === 'extension') return 'extension';
  return 'unknown';
}

export const LifecycleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { themeMode, rehydrateFromStorage } = useApp();
  const { user, rehydrateUserFromStorage } = useAuth();

  const [currentAppState, setCurrentAppState] = useState<LifecycleStateLabel>(() =>
    normalizeState(AppState.currentState)
  );
  const [previousAppState, setPreviousAppState] = useState<LifecycleStateLabel | null>(null);
  const [isListenerEnabled, setIsListenerEnabled] = useState<boolean>(true);
  const [listenerAttachCount, setListenerAttachCount] = useState<number>(1);
  const [listenerCleanupCount, setListenerCleanupCount] = useState<number>(0);
  const [backgroundCount, setBackgroundCount] = useState<number>(0);
  const [foregroundReturnCount, setForegroundReturnCount] = useState<number>(0);
  const [lastBackgroundAt, setLastBackgroundAt] = useState<string | null>(null);
  const [lastForegroundAt, setLastForegroundAt] = useState<string | null>(null);
  const [lastSnapshot, setLastSnapshot] = useState<LifecycleSnapshot | null>(null);
  const [lifecycleLogs, setLifecycleLogs] = useState<LifecycleLogItem[]>([]);

  const appStateRef = useRef<LifecycleStateLabel>(normalizeState(AppState.currentState));
  const userNameRef = useRef<string | undefined>(user?.name);
  const themeModeRef = useRef<string>(themeMode);

  useEffect(() => {
    userNameRef.current = user?.name;
  }, [user?.name]);

  useEffect(() => {
    themeModeRef.current = themeMode;
  }, [themeMode]);

  // Hydrate persisted lifecycle logs & last snapshot on mount
  useEffect(() => {
    let mounted = true;
    async function hydrateLifecycle() {
      try {
        const [logsRaw, snapRaw] = await Promise.all([
          AsyncStorage.getItem(LIFECYCLE_LOGS_KEY),
          AsyncStorage.getItem(LIFECYCLE_SNAPSHOT_KEY),
        ]);
        if (!mounted) return;
        if (logsRaw) {
          setLifecycleLogs(JSON.parse(logsRaw));
        } else {
          const initialLog: LifecycleLogItem = {
            id: `lc-init-${Date.now()}`,
            fromState: 'launch',
            toState: normalizeState(AppState.currentState),
            timestamp: new Date().toISOString(),
            note: 'Aplikasi dibuka & status AppState diinisialisasi.',
            source: 'system',
          };
          setLifecycleLogs([initialLog]);
        }
        if (snapRaw) {
          setLastSnapshot(JSON.parse(snapRaw));
        }
      } catch {
        // ignore storage errors
      }
    }
    void hydrateLifecycle();
    return () => {
      mounted = false;
    };
  }, []);

  const appendLog = useCallback((item: LifecycleLogItem) => {
    setLifecycleLogs((prev) => {
      const next = [item, ...prev.slice(0, 24)];
      void AsyncStorage.setItem(LIFECYCLE_LOGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const handleTransition = useCallback(
    (nextRaw: AppStateStatus | string, source: 'os_event' | 'simulation') => {
      const prev = appStateRef.current;
      const next = normalizeState(nextRaw);
      if (prev === next) return;

      const nowIso = new Date().toISOString();
      appStateRef.current = next;
      setPreviousAppState(prev);
      setCurrentAppState(next);

      let note = `AppState berubah: ${prev} → ${next}.`;

      if (next === 'background' || next === 'inactive') {
        if (next === 'background') {
          setBackgroundCount((c) => c + 1);
          setLastBackgroundAt(nowIso);
        }
        const snapshot: LifecycleSnapshot = {
          savedAt: nowIso,
          lastState: next,
          userName: userNameRef.current,
          themeMode: themeModeRef.current,
        };
        setLastSnapshot(snapshot);
        void AsyncStorage.setItem(LIFECYCLE_SNAPSHOT_KEY, JSON.stringify(snapshot));
        note =
          next === 'background'
            ? 'Aplikasi berpindah ke background; snapshot state disimpan ke AsyncStorage.'
            : 'Aplikasi mengalami interupsi sementara (inactive); UI dijeda dengan aman.';
      } else if (next === 'active' && (prev === 'background' || prev === 'inactive')) {
        setForegroundReturnCount((c) => c + 1);
        setLastForegroundAt(nowIso);
        // Ensure UI & state remain consistent upon foreground return
        void rehydrateFromStorage();
        void rehydrateUserFromStorage();
        note = 'Kembali ke foreground (active); data & UI diverifikasi konsisten.';
      }

      appendLog({
        id: `lc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromState: prev,
        toState: next,
        timestamp: nowIso,
        note,
        source,
      });
    },
    [appendLog, rehydrateFromStorage, rehydrateUserFromStorage]
  );

  // Task 03: Subscribe to React Native AppState and clean up with subscription.remove()
  useEffect(() => {
    if (!isListenerEnabled) return;

    const subscription = AppState.addEventListener('change', (nextState) => {
      handleTransition(nextState, 'os_event');
    });

    let webCleanup: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisibilityChange = () => {
        handleTransition(document.hidden ? 'background' : 'active', 'os_event');
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      webCleanup = () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      subscription.remove();
      webCleanup?.();
    };
  }, [handleTransition, isListenerEnabled]);

  const setListenerEnabled = useCallback(
    (enabled: boolean) => {
      setIsListenerEnabled(enabled);
      if (enabled) {
        setListenerAttachCount((c) => c + 1);
      } else {
        setListenerCleanupCount((c) => c + 1);
      }
      appendLog({
        id: `lc-listener-${Date.now()}`,
        fromState: appStateRef.current,
        toState: appStateRef.current,
        timestamp: new Date().toISOString(),
        note: enabled
          ? 'AppState.addEventListener("change") dipasang ulang.'
          : 'subscription.remove() dipanggil — listener AppState dibersihkan.',
        source: 'system',
      });
    },
    [appendLog]
  );

  const simulateAppStateChange = useCallback(
    (nextState: 'active' | 'inactive' | 'background') => {
      if (!isListenerEnabled) {
        appendLog({
          id: `lc-ignored-${Date.now()}`,
          fromState: appStateRef.current,
          toState: appStateRef.current,
          timestamp: new Date().toISOString(),
          note: `Event simulasi "${nextState}" tidak diproses karena listener sedang dilepas (subscription.remove()).`,
          source: 'system',
        });
        return;
      }
      handleTransition(nextState, 'simulation');
    },
    [appendLog, handleTransition, isListenerEnabled]
  );

  const clearLifecycleLogs = useCallback(async () => {
    setLifecycleLogs([]);
    await AsyncStorage.removeItem(LIFECYCLE_LOGS_KEY);
  }, []);

  return (
    <LifecycleContext.Provider
      value={{
        currentAppState,
        previousAppState,
        isListenerEnabled,
        listenerAttachCount,
        listenerCleanupCount,
        backgroundCount,
        foregroundReturnCount,
        lastBackgroundAt,
        lastForegroundAt,
        lastSnapshot,
        lifecycleLogs,
        setListenerEnabled,
        simulateAppStateChange,
        clearLifecycleLogs,
      }}
    >
      {children}
    </LifecycleContext.Provider>
  );
};

export const useLifecycle = () => {
  const ctx = useContext(LifecycleContext);
  if (!ctx) {
    throw new Error('useLifecycle must be used within a LifecycleProvider');
  }
  return ctx;
};
