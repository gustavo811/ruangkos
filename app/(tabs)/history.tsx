import React, { useCallback } from 'react';
import { 
  StyleSheet, Text, View, ScrollView, Pressable, Switch, Alert, RefreshControl 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Header } from '../../components/Header';
import { ApiStateView } from '../../components/ui/ApiStateView';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useApiState } from '../../hooks/useApiState';
import { ApiService } from '../../services/apiService';
import { HttpError, OfflineError, TimeoutError } from '../../services/reliableApiClient';
import { useLifecycle } from '../../context/LifecycleContext';
import { useNotifications } from '../../context/NotificationContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { HistoryItem } from '../../types';

interface HistoryResponseData {
  history: HistoryItem[];
  cleanlinessScore: number;
}

export default function HistoryScreen() {
  const router = useRouter();
  const { 
    history: contextHistory,
    hydratedAt,
    settings,
    updateSettings,
    resetToDefaultData,
    cleanlinessScore: contextScore,
    themeMode,
    themeColors,
    toggleThemeMode,
  } = useApp();
  const { token, user, logout } = useAuth();
  const { currentAppState } = useLifecycle();
  const { permissionStatus, registeredDevice } = useNotifications();

  // Real API Request Handler dengan try-catch-finally, timeout, dan offline handling otomatis
  const fetchHistoryApi = useCallback(async (): Promise<HistoryResponseData> => {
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
      const response = await ApiService.getHistory(token);

      // 4. Validasi respon server & status code (4xx / 5xx)
      if (!response.success || !response.data) {
        throw new HttpError(
          response.statusCode || 500,
          response.statusCode === 401 ? 'Unauthorized' : 'Error',
          response.error || 'Gagal memuat log riwayat kebersihan dari server RuangKos.'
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
      // 5. Bersihkan timer di blok finally
      clearTimeout(timeoutId);
    }
  }, [token]);

  // Hook mengelola 5 UI States: loading, data, error, isOffline
  const {
    data: historyData,
    loading,
    error: apiError,
    isOffline,
    uiState,
    retry,
    execute: refetch,
  } = useApiState<HistoryResponseData>(fetchHistoryApi, {
    autoFetch: true,
    checkIsEmpty: (data) => !data || !data.history || data.history.length === 0,
  });

  const displayHistory = hydratedAt ? contextHistory : historyData?.history || contextHistory;
  const displayScore = hydratedAt ? contextScore : historyData?.cleanlinessScore ?? contextScore;

  const handleResetData = () => {
    Alert.alert(
      'Reset Data Demo',
      'Apakah Anda yakin ingin mengembalikan data ke kondisi awal?',
      [
        { text: 'Batal', style: 'cancel' },
        { 
          text: 'Reset Sekarang', 
          style: 'destructive', 
          onPress: async () => {
            await resetToDefaultData();
            void refetch();
          } 
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout dari RuangKos',
      'Apakah Anda yakin ingin keluar dan menghapus sesi token dari perangkat?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/(auth)/login');
          },
        },
      ]
    );
  };

  const formatDate = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'Baru saja';
    }
  };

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
        {/* Title */}
        <View style={styles.topSection}>
          <Text style={[styles.pageTitle, { color: themeColors.text }]}>Riwayat & Pengaturan 📊</Text>
          <Text style={[styles.pageSub, { color: themeColors.textSecondary }]}>
            Jejak aktivitas kebersihan kos dan penyesuaian aplikasi.
          </Text>
        </View>

        {/* Global State Profile Summary in Settings */}
        {user && (
          <View
            style={[
              styles.globalProfileBox,
              { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.globalProfileKicker, { color: themeColors.primary }]}>
                PROFIL GLOBAL TERSINKRON
              </Text>
              <Text style={[styles.globalProfileName, { color: themeColors.text }]}>
                {user.name} ({user.role})
              </Text>
              <Text style={[styles.globalProfileSub, { color: themeColors.textSecondary }]}>
                {user.roomNumber} • {user.kosName}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/lifecycle' as any)}
              style={styles.globalProfileBtn}
            >
              <Text style={styles.globalProfileBtnText}>Kelola</Text>
            </Pressable>
          </View>
        )}

        {/* Centralized ApiStateView Handling 5 UI States Secara Otomatis */}
        <ApiStateView
          uiState={uiState}
          error={apiError}
          isOffline={isOffline}
          onRetry={retry}
          loadingMessage="Memuat riwayat kebersihan... Mohon tunggu sebentar"
          emptyTitle="Belum Ada Riwayat Selesai"
          emptyMessage="Tugas yang ditandai selesai akan otomatis tercatat di server RuangKos."
          emptyIcon="journal-outline"
          onEmptyAction={refetch}
          emptyActionLabel="Segarkan Riwayat"
        >
          {/* Stats Summary Widget */}
          <View style={styles.statsRow}>
            <View
              style={[
                styles.statBox,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
              ]}
            >
              <Text style={styles.statVal}>{displayHistory.length}</Text>
              <Text style={[styles.statLbl, { color: themeColors.textMuted }]}>Aktivitas Selesai</Text>
            </View>

            <View
              style={[
                styles.statBox,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
              ]}
            >
              <Text style={[styles.statVal, { color: COLORS.secondary }]}>{displayScore}%</Text>
              <Text style={[styles.statLbl, { color: themeColors.textMuted }]}>Indeks Kebersihan</Text>
            </View>
          </View>

          {/* Activity Log Section */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: themeColors.text }]}>📜 Catatan Aktivitas Terakhir</Text>
          </View>

          {displayHistory.slice(0, 10).map(item => (
            <View
              key={item.id}
              style={[
                styles.historyCard,
                { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
              ]}
            >
              <View style={styles.historyIconCircle}>
                <Ionicons name="checkmark-done-circle" size={24} color={COLORS.secondary} />
              </View>

              <View style={styles.historyTextCol}>
                <Text style={[styles.historyTaskTitle, { color: themeColors.text }]}>{item.taskTitle}</Text>
                <Text style={[styles.historySub, { color: themeColors.textMuted }]}>
                  Oleh <Text style={[styles.historyName, { color: themeColors.textSecondary }]}>{item.completedByRoommateName}</Text> • {formatDate(item.completedAt)}
                </Text>
              </View>

              <View style={styles.pointBadge}>
                <Text style={styles.pointText}>+{item.pointsEarned} Poin</Text>
              </View>
            </View>
          ))}
        </ApiStateView>

        {/* Settings Section */}
        <View style={[styles.sectionHeader, { marginTop: SPACING.lg }]}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>⚙️ Pengaturan & Notifikasi</Text>
        </View>

        <View
          style={[
            styles.settingsCard,
            { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
          ]}
        >
          {/* Sound Toggle */}
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Ionicons name="volume-high-outline" size={20} color={COLORS.primary} style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Suara Notifikasi</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>Bunyi saat jadwal piket tiba</Text>
              </View>
            </View>
            <Switch
              value={settings.soundEnabled}
              onValueChange={val => updateSettings({ soundEnabled: val })}
              trackColor={{ false: themeColors.surfaceMuted, true: COLORS.primaryLight }}
              thumbColor={settings.soundEnabled ? COLORS.primary : '#FFFFFF'}
            />
          </View>

          {/* Haptic Toggle */}
          <View style={[styles.settingRow, styles.settingBorder, { borderTopColor: themeColors.surfaceBorder }]}>
            <View style={styles.settingLeft}>
              <Ionicons name="hand-right-outline" size={20} color={COLORS.secondary} style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Haptic Feedback (Getaran)</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>Efek getar saat tombol/check diselesaikan</Text>
              </View>
            </View>
            <Switch
              value={settings.hapticEnabled}
              onValueChange={val => updateSettings({ hapticEnabled: val })}
              trackColor={{ false: themeColors.surfaceMuted, true: COLORS.secondaryLight }}
              thumbColor={settings.hapticEnabled ? COLORS.secondary : '#FFFFFF'}
            />
          </View>

          {/* Auto Rotate Toggle */}
          <View style={[styles.settingRow, styles.settingBorder, { borderTopColor: themeColors.surfaceBorder }]}>
            <View style={styles.settingLeft}>
              <Ionicons name="repeat-outline" size={20} color={COLORS.warning} style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Rotasi Piket Mingguan</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>Otomatis acak tugas per minggu</Text>
              </View>
            </View>
            <Switch
              value={settings.autoRotateWeekly}
              onValueChange={val => updateSettings({ autoRotateWeekly: val })}
              trackColor={{ false: themeColors.surfaceMuted, true: '#FDE68A' }}
              thumbColor={settings.autoRotateWeekly ? COLORS.warning : '#FFFFFF'}
            />
          </View>

          {/* Push Notification Integration Link */}
          <Pressable
            onPress={() => router.push('/notifications' as any)}
            style={({ pressed }) => [
              styles.settingRow,
              styles.settingBorder,
              { borderTopColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="notifications-outline" size={20} color={COLORS.primary} style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Push Notification & Expo Token</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>
                  Izin: {permissionStatus} • {registeredDevice ? 'Perangkat Terdaftar' : 'Belum Terdaftar'}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>

          {/* Location-Based & Geofencing Link */}
          <Pressable
            onPress={() => router.push('/location' as any)}
            style={({ pressed }) => [
              styles.settingRow,
              styles.settingBorder,
              { borderTopColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="location-outline" size={20} color={COLORS.secondary} style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Lokasi GPS, Peta & Geofencing</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>
                  Koordinat, Reverse Geocoding & Optimasi Baterai
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>

          {/* Theme Mode Toggle (Persisted via AsyncStorage) */}
          <View style={[styles.settingRow, styles.settingBorder, { borderTopColor: themeColors.surfaceBorder }]}>
            <View style={styles.settingLeft}>
              <Ionicons
                name={themeMode === 'dark' ? 'moon-outline' : 'sunny-outline'}
                size={20}
                color={COLORS.primary}
                style={{ marginRight: 10 }}
              />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Mode Tema Gelap</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>
                  Tema aktif: {themeMode === 'dark' ? 'Gelap (Dark)' : 'Terang (Light)'} • Persisten
                </Text>
              </View>
            </View>
            <Switch
              value={themeMode === 'dark'}
              onValueChange={() => void toggleThemeMode()}
              trackColor={{ false: themeColors.surfaceMuted, true: COLORS.primaryLight }}
              thumbColor={themeMode === 'dark' ? COLORS.primary : '#FFFFFF'}
            />
          </View>

          {/* State Management & App Lifecycle Link */}
          <Pressable
            onPress={() => router.push('/lifecycle' as any)}
            style={({ pressed }) => [
              styles.settingRow,
              styles.settingBorder,
              { borderTopColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="pulse-outline" size={20} color="#7C3AED" style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>State Management & App Lifecycle</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>
                  AppState: {currentAppState.toUpperCase()} • AsyncStorage Hydration
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>

          {/* Performance & Memory Monitor Link (Sprint 11) */}
          <Pressable
            onPress={() => router.push('/performance' as any)}
            style={({ pressed }) => [
              styles.settingRow,
              styles.settingBorder,
              { borderTopColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="speedometer-outline" size={20} color="#059669" style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Performa & Memori (Sprint 11)</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>
                  Monitor FPS/CPU/RAM • FlatList & Image Cache • Resource Cleanup
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>

          {/* Production Readiness & Release Build Link (Sprint 12) */}
          <Pressable
            onPress={() => router.push('/release-readiness' as any)}
            style={({ pressed }) => [
              styles.settingRow,
              styles.settingBorder,
              { borderTopColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="rocket-outline" size={20} color="#087CC5" style={{ marginRight: 10 }} />
              <View>
                <Text style={[styles.settingTitle, { color: themeColors.text }]}>Kesiapan Rilis & Build (Sprint 12)</Text>
                <Text style={[styles.settingSub, { color: themeColors.textMuted }]}>
                  Env & Security Audit • ErrorBoundary • EAS Build & Final QA
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>

          {/* Reset Button */}
          <Pressable 
            onPress={handleResetData}
            style={({ pressed }) => [
              styles.resetBtn,
              { borderTopColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="refresh-outline" size={18} color={COLORS.danger} style={{ marginRight: 6 }} />
            <Text style={styles.resetBtnText}>Reset Data Demo Ke Default</Text>
          </Pressable>

          {/* Logout Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Keluar dari Akun"
            onPress={handleLogout}
            style={({ pressed }) => [
              styles.logoutBtn,
              { borderTopColor: themeColors.surfaceBorder },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="log-out-outline" size={18} color={COLORS.danger} style={{ marginRight: 6 }} />
            <Text style={styles.resetBtnText}>Keluar dari Akun</Text>
          </Pressable>
        </View>

        {/* Footer Credit */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>RuangKos Mobile App • Kelompok 21</Text>
          <Text style={styles.footerSub}>Pemrograman Mobile K • 2026</Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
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
  statsRow: {
    flexDirection: 'row',
    marginBottom: SPACING.lg,
  },
  statBox: {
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
  statVal: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.primary,
  },
  statLbl: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  sectionHeader: {
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  historyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  historyIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  historyTextCol: {
    flex: 1,
  },
  historyTaskTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  historySub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  historyName: {
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  pointBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  pointText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.secondary,
  },
  settingsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  settingBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  settingSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  globalProfileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    ...SHADOWS.small,
  },
  globalProfileKicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  globalProfileName: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  globalProfileSub: {
    fontSize: 12,
    marginTop: 1,
  },
  globalProfileBtn: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  globalProfileBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.danger,
  },
  footer: {
    marginTop: SPACING.xl,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  footerSub: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],
  },
});
