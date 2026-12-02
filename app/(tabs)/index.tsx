import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet, Text, View
} from 'react-native';
import { AddTaskModal } from '../../components/AddTaskModal';
import { CleanlinessProgressCard } from '../../components/CleanlinessProgressCard';
import { Header } from '../../components/Header';
import { SensorMonitorCard } from '../../components/SensorMonitorCard';
import { TaskCard } from '../../components/TaskCard';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useLifecycle } from '../../context/LifecycleContext';
import { useLocationTracking } from '../../context/LocationContext';
import { useNotifications } from '../../context/NotificationContext';
import { ApiService } from '../../services/apiService';
import { DayOfWeek } from '../../types';

export default function HomeScreen() {
  const router = useRouter();
  const { tasks, roommates, rotateWeeklySchedule, themeColors, themeMode } = useApp();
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
  const [modalVisible, setModalVisible] = useState(false);
  const [jwtEndpointOk, setJwtEndpointOk] = useState<boolean | null>(null);

  // Akses Endpoint Menu Utama: GET /api/v1/dashboard/overview dengan header Authorization: Bearer <token>
  useEffect(() => {
    let isMounted = true;
    async function fetchMenuUtama() {
      if (token) {
        const response = await ApiService.getDashboardOverview(token);
        if (isMounted) {
          setJwtEndpointOk(response.success);
        }
      }
    }
    void fetchMenuUtama();
    return () => {
      isMounted = false;
    };
  }, [token]);

  // Get Current Day of Week in Indonesian
  const getCurrentDayIndo = (): DayOfWeek => {
    const dayNames: DayOfWeek[] = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const now = new Date();
    return dayNames[now.getDay()];
  };

  const today = getCurrentDayIndo();

  // Tasks for today or 'Setiap Hari'
  const todayTasks = tasks.filter(t => t.assignedDay === today || t.assignedDay === 'Setiap Hari');

  // Who is on duty today?
  const todayRoommateIds = Array.from(new Set(todayTasks.map(t => t.assignedRoommateId)));
  const todayDutyRoommates = roommates.filter(r => todayRoommateIds.includes(r.id));

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <Header />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Global State Greeting Banner (Synced with Profile & Settings) */}
        <View
          style={[
            styles.greetingCard,
            { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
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
              {user?.role || 'Penghuni'} • {user?.roomNumber || 'Kamar'} • {user?.kosName || 'RuangKos'}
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
        </View>

        {/* Progress & Overview Card */}
        <CleanlinessProgressCard onAddTask={() => setModalVisible(true)} />

        {/* JWT Authorization Status Indicator */}
        {jwtEndpointOk && (
          <View style={styles.jwtBadgeContainer}>
            <View style={styles.jwtBadgeDot} />
            <Ionicons name="shield-checkmark" size={13} color="#10B981" style={{ marginRight: 6 }} />
            <Text style={styles.jwtBadgeText}>
              Menu Utama Terotorisasi JWT (Bearer Token Aktif)
            </Text>
          </View>
        )}

        {/* Push Notification Integration Status Card */}
        <Pressable
          onPress={() => router.push('/notifications' as any)}
          style={({ pressed }) => [styles.pushCard, pressed && styles.pressed]}
        >
          <View style={styles.pushCardIcon}>
            <Ionicons name="notifications" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.pushCardTitle}>Push Notification Integration</Text>
              {unreadCount > 0 && (
                <View style={styles.pushUnreadPill}>
                  <Text style={styles.pushUnreadPillText}>{unreadCount} Baru</Text>
                </View>
              )}
            </View>
            <Text style={styles.pushCardSub} numberOfLines={1}>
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
          style={({ pressed }) => [styles.locationCard, pressed && styles.pressed]}
        >
          <View style={styles.locationCardIcon}>
            <Ionicons name="location" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.pushCardTitle}>Lokasi GPS & Geofencing</Text>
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
            <Text style={styles.pushCardSub} numberOfLines={1}>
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

        {/* Real-time Accelerometer & Motion Detection Card */}
        <SensorMonitorCard />

        {/* Quick Action Bar */}
        <View style={styles.quickBar}>
          <Pressable
            onPress={() => setModalVisible(true)}
            style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#EEF2FF' }]}>
              <Ionicons name="add" size={20} color={COLORS.primary} />
            </View>
            <Text style={styles.actionTitle}>Tambah</Text>
            <Text style={styles.actionSub}>Tugas Piket</Text>
          </Pressable>

          <Pressable
            onPress={rotateWeeklySchedule}
            style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#ECFDF5' }]}>
              <Ionicons name="shuffle" size={20} color={COLORS.secondary} />
            </View>
            <Text style={styles.actionTitle}>Acak Jadwal</Text>
            <Text style={styles.actionSub}>Rotasi Mingguan</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/notifications' as any)}
            style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="notifications" size={20} color={COLORS.warning} />
            </View>
            <Text style={styles.actionTitle}>Push Demo</Text>
            <Text style={styles.actionSub}>Notifikasi</Text>
          </Pressable>
        </View>

        {/* Today's Duty Hero Section */}
        <View style={styles.sectionHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="sparkles" size={18} color={COLORS.primary} style={{ marginRight: 6 }} />
            <Text style={styles.sectionTitle}>Piket Hari Ini ({today})</Text>
          </View>
          <Text style={styles.sectionBadge}>{todayTasks.length} Tugas</Text>
        </View>

        {/* Duty Roommates Badge Banner */}
        {todayDutyRoommates.length > 0 && (
          <View style={styles.dutyBanner}>
            <Text style={styles.dutyBannerLabel}>👑 Petugas Piket Hari Ini:</Text>
            <View style={styles.dutyAvatarsRow}>
              {todayDutyRoommates.map(r => (
                <View key={r.id} style={styles.dutyBadge}>
                  <View style={[styles.dutyAvatar, { backgroundColor: r.avatarColor }]}>
                    <Text style={styles.dutyAvatarText}>{r.name[0]}</Text>
                  </View>
                  <Text style={styles.dutyName}>{r.name}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Today's Task List */}
        {todayTasks.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="happy-outline" size={42} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Tidak ada piket hari ini!</Text>
            <Text style={styles.emptySub}>Nikmati hari santai di kos, atau tambah tugas baru jika perlu.</Text>
          </View>
        ) : (
          todayTasks.map(task => (
            <TaskCard key={task.id} task={task} />
          ))
        )}

        {/* All Remaining Tasks Overview */}
        <View style={[styles.sectionHeader, { marginTop: SPACING.lg }]}>
          <Text style={styles.sectionTitle}>📋 Semua Jadwal Kebersihan</Text>
          <Text style={styles.sectionBadge}>{tasks.length} Total</Text>
        </View>

        {tasks.map(task => (
          <TaskCard key={`all-${task.id}`} task={task} />
        ))}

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
  quickBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  actionCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    alignItems: 'center',
    marginHorizontal: 4,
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
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.text,
  },
  actionSub: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  sectionBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  dutyBanner: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.primaryLight,
  },
  dutyBannerLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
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
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    marginRight: 8,
    marginBottom: 4,
  },
  dutyAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  dutyAvatarText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  jwtBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },
  jwtBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 6,
  },
  jwtBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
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
    fontWeight: '700',
    color: COLORS.text,
  },
  emptyState: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textSecondary,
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
    ...SHADOWS.large,
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
  },
});
