import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { 
  StyleSheet, Text, View, ScrollView, Pressable, RefreshControl 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Header } from '../../components/Header';
import { TaskCard } from '../../components/TaskCard';
import { AddTaskModal } from '../../components/AddTaskModal';
import { ApiStateView } from '../../components/ui/ApiStateView';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useSensor } from '../../context/SensorContext';
import { useApiState } from '../../hooks/useApiState';
import { ApiService } from '../../services/apiService';
import { HttpError, OfflineError, TimeoutError } from '../../services/reliableApiClient';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { DayOfWeek, Task, Roommate } from '../../types';

interface ScheduleResponseData {
  tasks: Task[];
  roommates: Roommate[];
}

export default function ScheduleScreen() {
  const { tasks: contextTasks, roommates: contextRoommates, hydratedAt, rotateWeeklySchedule } = useApp();
  const { token } = useAuth();
  const { shakeCount, shakeAction, setShakeAction, isShaking } = useSensor();
  const isFocusedRef = useRef(false);
  const prevShakeCountRef = useRef(shakeCount);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Senin');
  const [modalVisible, setModalVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      return () => {
        isFocusedRef.current = false;
      };
    }, [])
  );

  // Jika pengguna menggoyangkan HP saat berada di tab Jadwal (meski mode di Sensor bukan rotate_schedule),
  // pastikan jadwal tetap ikut teracak.
  useEffect(() => {
    if (shakeCount > prevShakeCountRef.current) {
      prevShakeCountRef.current = shakeCount;
      if (isFocusedRef.current && shakeAction !== 'rotate_schedule') {
        void rotateWeeklySchedule();
      }
    } else {
      prevShakeCountRef.current = shakeCount;
    }
  }, [rotateWeeklySchedule, shakeAction, shakeCount]);

  // Real API Request Handler dengan try-catch-finally, timeout, dan offline handling otomatis
  const fetchScheduleApi = useCallback(async (): Promise<ScheduleResponseData> => {
    // 1. Deteksi kondisi offline secara otomatis
    if (typeof navigator !== 'undefined' && 'onLine' in navigator && !navigator.onLine) {
      throw new OfflineError('Tidak ada koneksi internet. Pastikan perangkat terhubung ke Wi-Fi atau Data Seluler.');
    }

    // 2. Setup AbortController untuk penanganan Timeout (5 detik)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, 5000);

    try {
      // 3. Request ke API endpoint dengan otorisasi JWT Bearer
      const response = await ApiService.getSchedule(token);

      // 4. Validasi respon server & status code (4xx / 5xx)
      if (!response.success || !response.data) {
        throw new HttpError(
          response.statusCode || 500,
          response.statusCode === 401 ? 'Unauthorized' : 'Error',
          response.error || 'Gagal memuat jadwal mingguan dari server RuangKos.'
        );
      }

      return response.data;
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw new TimeoutError('Batas waktu koneksi 5 detik terlampaui. Server tidak merespons.');
      }
      if (
        err instanceof TypeError ||
        err.message?.includes('Network request failed') ||
        err.message?.includes('Failed to fetch')
      ) {
        throw new OfflineError('Koneksi internet terputus. Pastikan perangkat terhubung ke jaringan.');
      }
      throw err;
    } finally {
      // 5. Selalu bersihkan timer timeout di blok finally
      clearTimeout(timeoutId);
    }
  }, [token]);

  // Hook mengelola 5 UI States: loading, data, error, isOffline
  const {
    data: scheduleData,
    loading,
    error: apiError,
    isOffline,
    uiState,
    retry,
    execute: refetch,
  } = useApiState<ScheduleResponseData>(fetchScheduleApi, {
    autoFetch: true,
    checkIsEmpty: (data) => !data || !data.tasks || data.tasks.length === 0,
  });

  const daysList: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

  const allTasks = useMemo(
    () => (hydratedAt ? contextTasks : scheduleData?.tasks || contextTasks),
    [contextTasks, hydratedAt, scheduleData?.tasks]
  );
  const allRoommates = useMemo(
    () => (hydratedAt ? contextRoommates : scheduleData?.roommates || contextRoommates),
    [contextRoommates, hydratedAt, scheduleData?.roommates]
  );

  // Tasks for selected day plus 'Setiap Hari'
  const dayTasks = useMemo(
    () => allTasks.filter((t) => t.assignedDay === selectedDay || t.assignedDay === 'Setiap Hari'),
    [allTasks, selectedDay]
  );

  // Assigned Roommates on selected day
  const assignedRoommates = useMemo(() => {
    const assignedRoommateIds = new Set(dayTasks.map((t) => t.assignedRoommateId));
    return allRoommates.filter((r) => assignedRoommateIds.has(r.id));
  }, [allRoommates, dayTasks]);

  return (
    <View style={styles.container}>
      <Header />

      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => { refetch(); }}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Title */}
        <View style={styles.topSection}>
          <Text style={styles.pageTitle}>Jadwal Mingguan 📅</Text>
          <Text style={styles.pageSub}>Pembagian tugas kebersihan harian untuk masing-masing anak kos.</Text>
        </View>

        {/* Centralized ApiStateView Handling 5 UI States Secara Otomatis */}
        <ApiStateView
          uiState={uiState}
          error={apiError}
          isOffline={isOffline}
          onRetry={retry}
          loadingMessage="Memuat jadwal mingguan... Mohon tunggu sebentar"
          emptyTitle="Belum Ada Jadwal Piket"
          emptyMessage="Data jadwal piket kos saat ini belum tersedia di server RuangKos."
          onEmptyAction={refetch}
          emptyActionLabel="Segarkan Jadwal"
        >
          {/* Auto Rotate Banner Button */}
          <View style={styles.rotateCard}>
            <View style={styles.rotateTextCol}>
              <Text style={styles.rotateTitle}>Rotasi Piket Otomatis ⚡</Text>
              <Text style={styles.rotateSub}>
                Acak tugas secara adil di antara semua penghuni kos setiap minggunya.
              </Text>
              <Pressable
                onPress={() => setShakeAction('rotate_schedule')}
                style={[styles.shakeHintBadge, isShaking && styles.shakeHintBadgeActive]}
              >
                <Ionicons
                  name={isShaking ? 'flash' : 'phone-portrait-outline'}
                  size={12}
                  color={isShaking ? '#FFFFFF' : COLORS.primary}
                />
                <Text style={[styles.shakeHintText, isShaking && { color: '#FFFFFF' }]}>
                  {isShaking
                    ? 'Goyangan terdeteksi! Mengacak...'
                    : 'Goyang HP di tab ini untuk acak otomatis'}
                </Text>
              </Pressable>
            </View>

            <Pressable 
              onPress={rotateWeeklySchedule}
              style={({ pressed }) => [styles.rotateBtn, pressed && styles.pressed]}
            >
              <Ionicons name="shuffle-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.rotateBtnText}>Acak Jadwal</Text>
            </Pressable>
          </View>

          {/* Days Selector Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.daysScrollView}>
            {daysList.map(d => {
              const count = allTasks.filter(t => t.assignedDay === d || t.assignedDay === 'Setiap Hari').length;
              const isSelected = selectedDay === d;

              return (
                <Pressable
                  key={d}
                  onPress={() => setSelectedDay(d)}
                  style={[styles.dayCard, isSelected && styles.dayCardActive]}
                >
                  <Text style={[styles.dayName, isSelected && styles.dayNameActive]}>{d}</Text>
                  <View style={[styles.dayCountBadge, isSelected && styles.dayCountBadgeActive]}>
                    <Text style={[styles.dayCountText, isSelected && styles.dayCountTextActive]}>
                      {count} Tugas
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Selected Day Summary Banner */}
          <View style={styles.dayBanner}>
            <View style={styles.dayBannerLeft}>
              <View style={styles.dayIconBox}>
                <Ionicons name="calendar" size={20} color={COLORS.primary} />
              </View>
              <View>
                <Text style={styles.dayBannerTitle}>Piket Hari {selectedDay}</Text>
                <Text style={styles.dayBannerSub}>
                  {assignedRoommates.length > 0 
                    ? `Petugas: ${assignedRoommates.map(r => r.name).join(', ')}`
                    : 'Belum ada petugas yang ditugaskan.'}
                </Text>
              </View>
            </View>
          </View>

          {/* Tasks List */}
          {dayTasks.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="sparkles-outline" size={42} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>Libur Piket Hari {selectedDay}!</Text>
              <Text style={styles.emptySub}>Tidak ada tugas khusus yang dijadwalkan untuk hari ini.</Text>
            </View>
          ) : (
            dayTasks.map(task => (
              <TaskCard key={task.id} task={task} />
            ))
          )}
        </ApiStateView>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Floating Add Button */}
      <Pressable 
        onPress={() => setModalVisible(true)}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </Pressable>

      <AddTaskModal 
        visible={modalVisible} 
        onClose={() => setModalVisible(false)} 
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
  },
  topSection: {
    marginBottom: SPACING.md,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
  },
  pageSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  rotateCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  rotateTextCol: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  rotateTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  rotateSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  shakeHintBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  shakeHintBadgeActive: {
    backgroundColor: COLORS.primary,
  },
  shakeHintText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
  },
  rotateBtn: {
    backgroundColor: COLORS.secondary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  rotateBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  daysScrollView: {
    marginBottom: SPACING.md,
  },
  dayCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginRight: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    minWidth: 78,
  },
  dayCardActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dayName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  dayNameActive: {
    color: '#FFFFFF',
  },
  dayCountBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  dayCountBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  dayCountText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
  },
  dayCountTextActive: {
    color: '#FFFFFF',
  },
  dayBanner: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  dayBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dayIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  dayBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  dayBannerSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderStyle: 'dashed',
    marginTop: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.medium,
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.9,
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],
  },
});
