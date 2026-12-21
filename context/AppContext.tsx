import React, { createContext, useCallback, useContext, useState, useEffect, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {
  DayOfWeek,
  Task,
  Roommate,
  HistoryItem,
  AppSettings,
  ActiveInAppNotification,
  NotificationCategory,
} from '../types';
import { 
  INITIAL_ROOMMATES, 
  INITIAL_TASKS, 
  INITIAL_HISTORY, 
  INITIAL_SETTINGS 
} from '../constants/initialData';
import { AppThemeColors, ThemeMode, getThemeColors } from '../constants/theme';

interface AppContextType {
  tasks: Task[];
  roommates: Roommate[];
  history: HistoryItem[];
  settings: AppSettings;
  activeNotification: ActiveInAppNotification | null;
  
  // Task Actions
  addTask: (task: Omit<Task, 'id' | 'isCompleted'>) => Promise<void>;
  toggleTaskComplete: (taskId: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  editTask: (task: Task) => Promise<void>;

  // Roommate Actions
  addRoommate: (roommate: Omit<Roommate, 'id' | 'score' | 'tasksCompletedCount'>) => Promise<void>;
  deleteRoommate: (id: string) => Promise<void>;

  // Schedule Actions
  rotateWeeklySchedule: () => Promise<void>;

  // Notification Simulation Actions
  triggerNotification: (
    title: string,
    message: string,
    options?: {
      id?: string;
      targetRoute?: string;
      category?: NotificationCategory;
    }
  ) => void;
  dismissNotification: () => void;

  // Settings Actions
  updateSettings: (newSettings: Partial<AppSettings>) => Promise<void>;
  resetToDefaultData: () => Promise<void>;

  // Theme & Persistence Hydration (Sprint 10)
  themeMode: ThemeMode;
  themeColors: AppThemeColors;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  toggleThemeMode: () => Promise<void>;
  hydratedAt: string | null;
  lastPersistedAt: string | null;
  rehydrateFromStorage: () => Promise<void>;

  // Stats
  cleanlinessScore: number;
}

const STORAGE_KEYS = {
  TASKS: '@ruangkos_tasks_v1',
  ROOMMATES: '@ruangkos_roommates_v1',
  HISTORY: '@ruangkos_history_v1',
  SETTINGS: '@ruangkos_settings_v1',
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [roommates, setRoommates] = useState<Roommate[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [activeNotification, setActiveNotification] = useState<ActiveInAppNotification | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hydratedAt, setHydratedAt] = useState<string | null>(null);
  const [lastPersistedAt, setLastPersistedAt] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const tasksJson = await AsyncStorage.getItem(STORAGE_KEYS.TASKS);
      const roommatesJson = await AsyncStorage.getItem(STORAGE_KEYS.ROOMMATES);
      const historyJson = await AsyncStorage.getItem(STORAGE_KEYS.HISTORY);
      const settingsJson = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);

      if (tasksJson) setTasks(JSON.parse(tasksJson));
      else setTasks(INITIAL_TASKS);

      if (roommatesJson) setRoommates(JSON.parse(roommatesJson));
      else setRoommates(INITIAL_ROOMMATES);

      if (historyJson) setHistory(JSON.parse(historyJson));
      else setHistory(INITIAL_HISTORY);

      if (settingsJson) setSettings({ ...INITIAL_SETTINGS, ...JSON.parse(settingsJson) });
      else setSettings(INITIAL_SETTINGS);

      setHydratedAt(new Date().toISOString());
    } catch (e) {
      console.error('Failed to load storage data:', e);
      setTasks(INITIAL_TASKS);
      setRoommates(INITIAL_ROOMMATES);
      setHistory(INITIAL_HISTORY);
      setSettings(INITIAL_SETTINGS);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Load state on mount (Hydration)
  useEffect(() => {
    void loadData();
  }, [loadData]);

  const tasksRef = useRef<Task[]>(tasks);
  const roommatesRef = useRef<Roommate[]>(roommates);
  const historyRef = useRef<HistoryItem[]>(history);
  const settingsRef = useRef<AppSettings>(settings);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    roommatesRef.current = roommates;
  }, [roommates]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Helper to trigger haptics (stable via settingsRef)
  const triggerHaptic = useCallback((type: 'success' | 'medium' | 'light' = 'medium') => {
    if (!settingsRef.current.hapticEnabled) return;
    try {
      if (type === 'success') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (type === 'medium') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {
      // safe fallback for web
    }
  }, []);

  // Notification Simulation
  const triggerNotification = useCallback(
    (
      title: string,
      message: string,
      options?: {
        id?: string;
        targetRoute?: string;
        category?: NotificationCategory;
      }
    ) => {
      setActiveNotification({
        id: options?.id,
        title,
        message,
        visible: true,
        targetRoute: options?.targetRoute,
        category: options?.category,
      });
    },
    []
  );

  const dismissNotification = useCallback(() => {
    setActiveNotification((prev) => {
      if (!prev || !prev.visible) return prev;
      return { ...prev, visible: false };
    });
  }, []);

  // Task Actions
  const addTask = useCallback(async (newTaskData: Omit<Task, 'id' | 'isCompleted'>) => {
    const newTask: Task = {
      ...newTaskData,
      id: `task-${Date.now()}`,
      isCompleted: false,
    };
    const updated = [newTask, ...tasksRef.current];
    setTasks(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updated));
    triggerHaptic('success');
  }, [triggerHaptic]);

  const toggleTaskComplete = useCallback(async (taskId: string) => {
    const currentTasks = tasksRef.current;
    const currentRoommates = roommatesRef.current;
    const currentHistory = historyRef.current;

    const targetTask = currentTasks.find(t => t.id === taskId);
    if (!targetTask) return;

    const willBeCompleted = !targetTask.isCompleted;
    const nowIso = new Date().toISOString();

    const assignedRoommate = currentRoommates.find(r => r.id === targetTask.assignedRoommateId);
    const roommateName = assignedRoommate ? assignedRoommate.name : 'Penghuni Kos';

    const updatedTasks = currentTasks.map(t => {
      if (t.id === taskId) {
        return {
          ...t,
          isCompleted: willBeCompleted,
          completedAt: willBeCompleted ? nowIso : undefined,
          completedBy: willBeCompleted ? roommateName : undefined,
        };
      }
      return t;
    });

    setTasks(updatedTasks);
    await AsyncStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updatedTasks));

    // Update Roommate score and add to history if completed
    if (willBeCompleted && assignedRoommate) {
      const points = targetTask.priority === 'Tinggi' ? 20 : targetTask.priority === 'Sedang' ? 15 : 10;
      
      const updatedRoommates = currentRoommates.map(r => {
        if (r.id === assignedRoommate.id) {
          return {
            ...r,
            score: r.score + points,
            tasksCompletedCount: r.tasksCompletedCount + 1,
          };
        }
        return r;
      });
      setRoommates(updatedRoommates);
      await AsyncStorage.setItem(STORAGE_KEYS.ROOMMATES, JSON.stringify(updatedRoommates));

      const newHistItem: HistoryItem = {
        id: `hist-${Date.now()}`,
        taskId: targetTask.id,
        taskTitle: targetTask.title,
        category: targetTask.category,
        completedByRoommateName: roommateName,
        completedAt: nowIso,
        pointsEarned: points,
      };
      const updatedHistory = [newHistItem, ...currentHistory];
      setHistory(updatedHistory);
      await AsyncStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(updatedHistory));

      triggerHaptic('success');
      triggerNotification('🎉 Tugas Selesai!', `${roommateName} menyelesaikan "${targetTask.title}" (+${points} Poin)`);
    } else {
      triggerHaptic('medium');
    }
  }, [triggerHaptic, triggerNotification]);

  const deleteTask = useCallback(async (taskId: string) => {
    const updated = tasksRef.current.filter(t => t.id !== taskId);
    setTasks(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updated));
    triggerHaptic('light');
  }, [triggerHaptic]);

  const editTask = useCallback(async (updatedTask: Task) => {
    const updated = tasksRef.current.map(t => (t.id === updatedTask.id ? updatedTask : t));
    setTasks(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updated));
    triggerHaptic('medium');
  }, [triggerHaptic]);

  // Roommate Actions
  const addRoommate = useCallback(async (roommateData: Omit<Roommate, 'id' | 'score' | 'tasksCompletedCount'>) => {
    const newRoommate: Roommate = {
      ...roommateData,
      id: `roommate-${Date.now()}`,
      score: 0,
      tasksCompletedCount: 0,
    };
    const updated = [...roommatesRef.current, newRoommate];
    setRoommates(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.ROOMMATES, JSON.stringify(updated));
    triggerHaptic('success');
  }, [triggerHaptic]);

  const deleteRoommate = useCallback(async (id: string) => {
    const updated = roommatesRef.current.filter(r => r.id !== id);
    setRoommates(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.ROOMMATES, JSON.stringify(updated));
    triggerHaptic('light');
  }, [triggerHaptic]);

  // Schedule Action: Shuffle & auto-rotate duties among roommates fairly
  const rotateWeeklySchedule = useCallback(async () => {
    const currentRoommates = roommatesRef.current;
    const currentTasks = tasksRef.current;
    if (currentRoommates.length === 0 || currentTasks.length === 0) return;

    const shuffleIds = (ids: string[]) => {
      const copy = [...ids];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const roommateIds = currentRoommates.map(r => r.id);

    // Build a balanced pool of roommates covering all tasks
    const balancedPool: string[] = [];
    while (balancedPool.length < currentTasks.length) {
      balancedPool.push(...shuffleIds(roommateIds));
    }
    const assignments = balancedPool.slice(0, currentTasks.length);

    // Ensure every task moves to a different roommate than before when multiple roommates exist
    if (roommateIds.length > 1) {
      for (let i = 0; i < currentTasks.length; i++) {
        if (assignments[i] === currentTasks[i].assignedRoommateId) {
          const swapIdx = assignments.findIndex(
            (candidate, idx) =>
              idx !== i &&
              candidate !== currentTasks[i].assignedRoommateId &&
              assignments[i] !== currentTasks[idx].assignedRoommateId
          );
          if (swapIdx !== -1) {
            [assignments[i], assignments[swapIdx]] = [assignments[swapIdx], assignments[i]];
          } else {
            const alternatives = roommateIds.filter(
              (id) => id !== currentTasks[i].assignedRoommateId
            );
            assignments[i] = alternatives[Math.floor(Math.random() * alternatives.length)];
          }
        }
      }
    }

    // Collect non-'Setiap Hari' days so daily tasks also rotate across days visibly
    const rotatingIndices: number[] = [];
    const rotatingDays: DayOfWeek[] = [];
    currentTasks.forEach((task, idx) => {
      if (task.assignedDay !== 'Setiap Hari') {
        rotatingIndices.push(idx);
        rotatingDays.push(task.assignedDay);
      }
    });

    if (rotatingDays.length > 1) {
      const shuffledDays = [...rotatingDays];
      for (let i = shuffledDays.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledDays[i], shuffledDays[j]] = [shuffledDays[j], shuffledDays[i]];
      }
      // Guarantee at least one day shifts if possible
      const allSameDay = shuffledDays.every((d, idx) => d === rotatingDays[idx]);
      if (allSameDay) {
        shuffledDays.push(shuffledDays.shift()!);
      }
      rotatingIndices.forEach((taskIdx, pos) => {
        rotatingDays[pos] = shuffledDays[pos];
      });
    }

    let rotatingCursor = 0;
    // Reassign roommates, days, and shuffle task order so changes are visible everywhere
    const reassignedTasks = currentTasks.map((task, index) => {
      const nextDay =
        task.assignedDay === 'Setiap Hari'
          ? 'Setiap Hari'
          : rotatingDays[rotatingCursor++] || task.assignedDay;
      return {
        ...task,
        assignedRoommateId: assignments[index],
        assignedDay: nextDay,
        isCompleted: false, // Reset weekly completion status on rotate
      };
    });

    for (let i = reassignedTasks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [reassignedTasks[i], reassignedTasks[j]] = [reassignedTasks[j], reassignedTasks[i]];
    }

    tasksRef.current = reassignedTasks;
    setTasks(reassignedTasks);
    await AsyncStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(reassignedTasks));
    setLastPersistedAt(new Date().toISOString());
    triggerHaptic('success');

    triggerNotification(
      '🔄 Jadwal Berhasil Diacak!',
      'Pembagian tugas kebersihan minggu ini telah diperbarui secara acak & adil.'
    );
  }, [triggerHaptic, triggerNotification]);

  // Settings
  const updateSettings = useCallback(async (newSettings: Partial<AppSettings>) => {
    const updated = { ...settingsRef.current, ...newSettings };
    setSettings(updated);
    await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
    setLastPersistedAt(new Date().toISOString());
  }, []);

  const themeMode: ThemeMode = settings.themeMode || 'light';
  const themeColors = useMemo(() => getThemeColors(themeMode), [themeMode]);

  const setThemeMode = useCallback(async (mode: ThemeMode) => {
    await updateSettings({ themeMode: mode });
    triggerHaptic('light');
  }, [triggerHaptic, updateSettings]);

  const toggleThemeMode = useCallback(async () => {
    await setThemeMode(settingsRef.current.themeMode === 'dark' ? 'light' : 'dark');
  }, [setThemeMode]);

  const rehydrateFromStorage = useCallback(async () => {
    await loadData();
    triggerHaptic('success');
  }, [loadData, triggerHaptic]);

  const resetToDefaultData = useCallback(async () => {
    setTasks(INITIAL_TASKS);
    setRoommates(INITIAL_ROOMMATES);
    setHistory(INITIAL_HISTORY);
    setSettings(INITIAL_SETTINGS);
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.TASKS,
      STORAGE_KEYS.ROOMMATES,
      STORAGE_KEYS.HISTORY,
      STORAGE_KEYS.SETTINGS,
    ]);
    triggerHaptic('success');
    triggerNotification('✨ Data Direset', 'Semua data telah dikembalikan ke kondisi demo awal.');
  }, [triggerHaptic, triggerNotification]);

  // Calculate Cleanliness Score (% of completed tasks out of total)
  const cleanlinessScore = useMemo(() => {
    const totalTasks = tasks.length;
    if (totalTasks === 0) return 100;
    const completedTasks = tasks.filter(t => t.isCompleted).length;
    return Math.round((completedTasks / totalTasks) * 100);
  }, [tasks]);

  const contextValue = useMemo<AppContextType>(
    () => ({
      tasks,
      roommates,
      history,
      settings,
      activeNotification,
      addTask,
      toggleTaskComplete,
      deleteTask,
      editTask,
      addRoommate,
      deleteRoommate,
      rotateWeeklySchedule,
      triggerNotification,
      dismissNotification,
      updateSettings,
      resetToDefaultData,
      themeMode,
      themeColors,
      setThemeMode,
      toggleThemeMode,
      hydratedAt,
      lastPersistedAt,
      rehydrateFromStorage,
      cleanlinessScore,
    }),
    [
      tasks,
      roommates,
      history,
      settings,
      activeNotification,
      addTask,
      toggleTaskComplete,
      deleteTask,
      editTask,
      addRoommate,
      deleteRoommate,
      rotateWeeklySchedule,
      triggerNotification,
      dismissNotification,
      updateSettings,
      resetToDefaultData,
      themeMode,
      themeColors,
      setThemeMode,
      toggleThemeMode,
      hydratedAt,
      lastPersistedAt,
      rehydrateFromStorage,
      cleanlinessScore,
    ]
  );

  if (!isLoaded) return null;

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
