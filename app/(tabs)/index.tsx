import React, { useState, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Href, useRouter } from 'expo-router';
import { Header } from '../../components/Header';
import { CleanlinessProgressCard } from '../../components/CleanlinessProgressCard';
import { SensorMonitorCard } from '../../components/SensorMonitorCard';
import { TaskCard } from '../../components/TaskCard';
import { AddTaskModal } from '../../components/AddTaskModal';
import { UserProfileModal } from '../../components/UserProfileModal';
import { ApiStateView } from '../../components/ui/ApiStateView';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useLifecycle } from '../../context/LifecycleContext';
import { useLocationTracking } from '../../context/LocationContext';
import { useNotifications } from '../../context/NotificationContext';
import { usePerformance } from '../../context/PerformanceContext';
import { useApiState } from '../../hooks/useApiState';
import { ApiService } from '../../services/apiService';
import { HttpError, OfflineError, TimeoutError } from '../../services/reliableApiClient';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { APP_CONFIG } from '../../config/env';
import { DayOfWeek, Task, Roommate, AuthUser } from '../../types';

interface DashboardResponseData {
  kosName: string;
  cleanlinessScore: number;
  pendingTasksCount: number;
  completedTasksCount: number;
  activeUser: AuthUser;
  tasks: Task[];
  roommates: Roommate[];
  serverTimestamp: string;
}

export default function HomeScreen() {
  const router = useRouter();
  const {
    tasks: contextTasks,
    roommates: contextRoommates,
    hydratedAt,
    rotateWeeklySchedule,
    themeColors,
    themeMode,
  } = useApp();
  const { token, user } = useAuth();
  const { currentAppState } = useLifecycle();
  const {
    permissionStatus,
    registeredDevice,
    expoPushToken,
    unreadCount,
  } = useNotifications();
  const {
    currentLocation,
    activeZone,
    isInsideGeofence,
    distanceMeters,
  } = useLocationTracking();
  const { metrics, recordRender } = usePerformance();
  recordRender('HomeScreen');
  const [modalVisible, setModalVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);

  // Real API Request Handler dengan try-catch-finally, timeout, dan offline handling otomatis
  const fetchDashboardApi = useCallback(async (): Promise<DashboardResponseData> => {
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
      const response = await ApiService.getDashboardOverview(token);

      // 4. Validasi respon server & status code (4xx / 5xx)
      if (!response.success || !response.data) {
        throw new HttpError(
          response.statusCode || 500,
          response.statusCode === 401 ? 'Unauthorized' : 'Error',
          response.error || 'Gagal memuat ringkasan menu utama dari server RuangKos.'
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
    data: dashboardData,
    loading,
    error: apiError,
    isOffline,
    uiState,
    retry,
    execute: refetch,
  } = useApiState<DashboardResponseData>(fetchDashboardApi, {
    autoFetch: true,
    checkIsEmpty: (data) => !data || !data.tasks || data.tasks.length === 0,
  });

  const today = useMemo<DayOfWeek>(() => {
    const dayNames: DayOfWeek[] = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return dayNames[new Date().getDay()];
  }, []);

  // Use live AppContext state once hydrated so rotations/edits reflect immediately
  const displayTasks = useMemo(
    () => (hydratedAt ? contextTasks : dashboardData?.tasks || contextTasks),
    [contextTasks, dashboardData?.tasks, hydratedAt]
  );
  const displayRoommates = useMemo(
    () => (hydratedAt ? contextRoommates : dashboardData?.roommates || contextRoommates),
    [contextRoommates, dashboardData?.roommates, hydratedAt]
  );

  // Tasks for today or 'Setiap Hari'
  const todayTasks = useMemo(
    () => displayTasks.filter((t) => t.assignedDay === today || t.assignedDay === 'Setiap Hari'),
    [displayTasks, today]
  );

  // Who is on duty today?
  const todayDutyRoommates = useMemo(() => {
    const todayRoommateIds = new Set(todayTasks.map((t) => t.assignedRoommateId));
    return displayRoommates.filter((r) => todayRoommateIds.has(r.id));
  }, [displayRoommates, todayTasks]);

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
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
        {/* Centralized ApiStateView Handling 5 UI States Secara Otomatis */}
        <ApiStateView
          uiState={uiState}
          error={apiError}
          isOffline={isOffline}
          onRetry={retry}
          loadingMessage="Memuat ringkasan beranda... Mohon tunggu sebentar"
          emptyTitle="Belum Ada Aktivitas Kos"
          emptyMessage="Data jadwal dan tugas kebersihan saat ini belum tersedia di server."
          onEmptyAction={refetch}
          emptyActionLabel="Segarkan Beranda"
        >
          {/* Global State Greeting Banner (Synced with Profile & Settings) */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buka Profil, Token JWT, dan Audit Keamanan"
            onPress={() => setProfileModalVisible(true)}
            style={({ pressed }) => [
              styles.greetingCard,
              { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.greetingAvatar, { backgroundColor: user?.avatarColor || COLORS.primary }]}>
              <Text style={styles.greetingAvatarText}>{(user?.name || 'R')[0]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.greetingTitle, { color: themeColors.text }]}>
                Halo, {user?.name || 'Penghuni Kos'}!
              </Text>
              <Text style={[styles.greetingSub, { color: themeColors.textSecondary }]}>
                {user?.role || 'Penghuni'} • {user?.roomNumber || 'Kamar'} • Ketuk untuk Profil & JWT
              </Text>
            </View>
            <View style={styles.themePill}>
              <Ionicons
                name={themeMode === 'dark' ? 'moon' : 'sunny'}
                size={12}
                color={COLORS.primary}
              />
              <Text style={styles.themePillText}>
                {themeMode === 'dark' ? 'Gelap' : 'Terang'}
              </Text>
            </View>
          </Pressable>

          {/* Progress & Overview Card */}
          <CleanlinessProgressCard onAddTask={() => setModalVisible(true)} />

          {/* JWT Authorization Status Indicator */}
          {dashboardData && (
            <View style={styles.jwtBadgeContainer}>
              <View style={styles.jwtBadgeDot} />
              <Ionicons name="shield-checkmark" size={13} color="#10B981" style={{ marginRight: 6 }} />
              <Text style={styles.jwtBadgeText}>
                Menu Utama Terotorisasi JWT (Bearer Token Aktif)
              </Text>
            </View>
          )}

          {/* Quick Action Bar */}
          <View style={styles.quickBar}>
            <Pressable 
              onPress={() => setModalVisible(true)}
              style={({ pressed }) => [
                styles.actionCard,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#EEF2FF' }]}>
                <Ionicons name="add" size={20} color={COLORS.primary} />
              </View>
              <Text style={[styles.actionTitle, { color: themeColors.text }]}>Tambah</Text>
              <Text style={[styles.actionSub, { color: themeColors.textMuted }]}>Tugas Piket</Text>
            </Pressable>

            <Pressable 
              onPress={rotateWeeklySchedule}
              style={({ pressed }) => [
                styles.actionCard,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#ECFDF5' }]}>
                <Ionicons name="shuffle" size={20} color={COLORS.secondary} />
              </View>
              <Text style={[styles.actionTitle, { color: themeColors.text }]}>Acak Jadwal</Text>
              <Text style={[styles.actionSub, { color: themeColors.textMuted }]}>Rotasi Mingguan</Text>
            </Pressable>

            <Pressable 
              onPress={() => router.push('/notifications' as any)}
              style={({ pressed }) => [
                styles.actionCard,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="notifications" size={20} color={COLORS.warning} />
              </View>
              <Text style={[styles.actionTitle, { color: themeColors.text }]}>Push Demo</Text>
              <Text style={[styles.actionSub, { color: themeColors.textMuted }]}>Notifikasi</Text>
            </Pressable>

            <Pressable 
              onPress={() => router.push('/(tabs)/location' as Href)}
              style={({ pressed }) => [
                styles.actionCard,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#FCE7F3' }]}>
                <Ionicons name="location" size={20} color={COLORS.accent} />
              </View>
              <Text style={[styles.actionTitle, { color: themeColors.text }]}>Lokasi Kos</Text>
              <Text style={[styles.actionSub, { color: themeColors.textMuted }]}>GPS & Peta</Text>
            </Pressable>
          </View>

          {/* Push Notification Integration Status Card */}
          <Pressable
            onPress={() => router.push('/notifications' as any)}
            style={({ pressed }) => [
              styles.pushCard,
              { backgroundColor: themeColors.surface },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.pushCardIcon}>
              <Ionicons name="notifications" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.pushCardTitle, { color: themeColors.text }]}>
                  Push Notification Integration
                </Text>
                {unreadCount > 0 && (
                  <View style={styles.pushUnreadPill}>
                    <Text style={styles.pushUnreadPillText}>{unreadCount} Baru</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.pushCardSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
                {registeredDevice
                  ? `Perangkat Terdaftar • ${expoPushToken?.substring(0, 24)}...`
                  : permissionStatus === 'granted'
                    ? 'Izin Aktif • Ketuk untuk registrasi & demo 7 langkah'
                    : 'Ketuk untuk aktifkan izin, token & uji notifikasi'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
          </Pressable>

          {/* Location-Based & Geofencing Status Card */}
          <Pressable
            onPress={() => router.push('/location' as any)}
            style={({ pressed }) => [
              styles.locationCard,
              { backgroundColor: themeColors.surface },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.locationCardIcon}>
              <Ionicons name="location" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.pushCardTitle, { color: themeColors.text }]}>
                  Lokasi GPS & Geofencing
                </Text>
                <View
                  style={[
                    styles.geoMiniPill,
                    { backgroundColor: isInsideGeofence ? '#DCFCE7' : '#FEF3C7' },
                  ]}
                >
                  <Text
                    style={[
                      styles.geoMiniPillText,
                      { color: isInsideGeofence ? '#15803D' : '#92400E' },
                    ]}
                  >
                    {isInsideGeofence ? 'Dalam Area' : `${distanceMeters}m`}
                  </Text>
                </View>
              </View>
              <Text style={[styles.pushCardSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
                {activeZone.label} • Lat {currentLocation.latitude.toFixed(4)}, Lng{' '}
                {currentLocation.longitude.toFixed(4)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.secondary} />
          </Pressable>

          {/* State Management & App Lifecycle Card (Sprint 10) */}
          <Pressable
            onPress={() => router.push('/lifecycle' as any)}
            style={({ pressed }) => [
              styles.lifecycleCard,
              { backgroundColor: themeColors.surface, borderColor: '#C4B5FD' },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.lifecycleCardIcon}>
              <Ionicons name="pulse" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.pushCardTitle, { color: themeColors.text }]}>
                  State Management & App Lifecycle
                </Text>
                <View style={styles.lifecyclePill}>
                  <Text style={styles.lifecyclePillText}>
                    {currentAppState.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={[styles.pushCardSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
                Global State • AsyncStorage Persistence • AppState Listener
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
          </Pressable>

          {/* Performance Optimization & Memory Management Card (Sprint 11) */}
          <Pressable
            onPress={() => router.push('/performance' as any)}
            style={({ pressed }) => [
              styles.lifecycleCard,
              { backgroundColor: themeColors.surface, borderColor: '#6EE7B7' },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.perfCardIcon}>
              <Ionicons name="speedometer" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.pushCardTitle, { color: themeColors.text }]}>
                  Performa & Memori (Sprint 11)
                </Text>
                <View style={styles.perfPill}>
                  <Text style={styles.perfPillText}>{metrics.fps} FPS</Text>
                </View>
              </View>
              <Text style={[styles.pushCardSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
                CPU {metrics.cpuUsagePercent}% • RAM {metrics.memoryMb} MB • Memo & Cleanup
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
          </Pressable>

          {/* Production Readiness & Release Engineering Card (Sprint 12) */}
          <Pressable
            onPress={() => router.push('/release-readiness' as any)}
            style={({ pressed }) => [
              styles.lifecycleCard,
              { backgroundColor: themeColors.surface, borderColor: '#93C5FD' },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.releaseCardIcon}>
              <Ionicons name="rocket" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.pushCardTitle, { color: themeColors.text }]}>
                  Kesiapan Rilis & Build (Sprint 12)
                </Text>
                <View style={styles.releasePill}>
                  <Text style={styles.releasePillText}>
                    v{APP_CONFIG.identity.version}
                  </Text>
                </View>
              </View>
              <Text style={[styles.pushCardSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
                {APP_CONFIG.appEnv.toUpperCase()} • ErrorBoundary • Security & EAS QA
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
          </Pressable>

          {/* Real-time Accelerometer & Motion Detection Card */}
          <SensorMonitorCard />

          {/* Today's Duty Hero Section */}
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="sparkles" size={18} color={COLORS.primary} style={{ marginRight: 6 }} />
              <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Piket Hari Ini ({today})</Text>
            </View>
            <Text style={styles.sectionBadge}>{todayTasks.length} Tugas</Text>
          </View>

          {/* Duty Roommates Badge Banner */}
          {todayDutyRoommates.length > 0 && (
            <View
              style={[
                styles.dutyBanner,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
              ]}
            >
              <Text style={[styles.dutyBannerLabel, { color: themeColors.textSecondary }]}>
                👑 Petugas Piket Hari Ini:
              </Text>
              <View style={styles.dutyAvatarsRow}>
                {todayDutyRoommates.map(r => (
                  <View
                    key={r.id}
                    style={[
                      styles.dutyBadge,
                      { backgroundColor: themeColors.background, borderColor: themeColors.surfaceBorder },
                    ]}
                  >
                    <View style={[styles.dutyAvatar, { backgroundColor: r.avatarColor }]}>
                      <Text style={styles.dutyAvatarText}>{r.name[0]}</Text>
                    </View>
                    <Text style={[styles.dutyName, { color: themeColors.text }]}>{r.name}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Today's Task List */}
          {todayTasks.length === 0 ? (
            <View
              style={[
                styles.emptyState,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
              ]}
            >
              <Ionicons name="happy-outline" size={42} color={themeColors.textMuted} />
              <Text style={[styles.emptyTitle, { color: themeColors.text }]}>Tidak ada piket hari ini!</Text>
              <Text style={[styles.emptySub, { color: themeColors.textMuted }]}>
                Nikmati hari santai di kos, atau tambah tugas baru jika perlu.
              </Text>
            </View>
          ) : (
            todayTasks.map(task => (
              <TaskCard key={task.id} task={task} />
            ))
          )}

          {/* All Remaining Tasks Overview */}
          <View style={[styles.sectionHeader, { marginTop: SPACING.lg }]}>
            <Text style={[styles.sectionTitle, { color: themeColors.text }]}>📋 Semua Jadwal Kebersihan</Text>
            <Text style={styles.sectionBadge}>{displayTasks.length} Total</Text>
          </View>

          {displayTasks.map(task => (
            <TaskCard key={`all-${task.id}`} task={task} />
          ))}
        </ApiStateView>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Floating Action Button */}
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

      <UserProfileModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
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
  jwtBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },
  jwtBadgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
    marginRight: 6,
  },
  jwtBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  quickBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  actionCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.xs + 2,
    alignItems: 'center',
    marginHorizontal: 3,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  actionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  actionSub: {
    fontSize: 9,
    color: COLORS.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  sectionBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  dutyBanner: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  dutyBannerLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  dutyAvatarsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dutyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginRight: 8,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  dutyAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  dutyAvatarText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pushCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.primaryLight,
    ...SHADOWS.small,
  },
  pushCardIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  pushCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  pushCardSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  pushUnreadPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  pushUnreadPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.danger,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: SPACING.md,
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    ...SHADOWS.small,
  },
  locationCardIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  greetingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: SPACING.md,
    borderWidth: 1,
    ...SHADOWS.small,
  },
  greetingAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  greetingAvatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  greetingTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  greetingSub: {
    fontSize: 11,
    marginTop: 1,
  },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  themePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
  },
  lifecycleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: SPACING.md,
    borderWidth: 1.5,
    ...SHADOWS.small,
  },
  lifecycleCardIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#7C3AED',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  lifecyclePill: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  lifecyclePillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#6D28D9',
  },
  perfCardIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  perfPill: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  perfPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#065F46',
  },
  releaseCardIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#087CC5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  releasePill: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  releasePillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  geoMiniPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  geoMiniPillText: {
    fontSize: 9,
    fontWeight: '800',
  },
  dutyName: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  emptyState: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderStyle: 'dashed',
    marginBottom: SPACING.lg,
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
