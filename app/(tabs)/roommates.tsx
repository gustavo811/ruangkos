import React, { useState, useCallback, useMemo } from 'react';
import { 
  StyleSheet, Text, View, ScrollView, Pressable, RefreshControl 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../../components/Header';
import { RoommateCard } from '../../components/RoommateCard';
import { AddRoommateModal } from '../../components/AddRoommateModal';
import { ApiStateView } from '../../components/ui/ApiStateView';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useApiState } from '../../hooks/useApiState';
import { ApiService } from '../../services/apiService';
import { HttpError, OfflineError, TimeoutError } from '../../services/reliableApiClient';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { Roommate } from '../../types';

export default function RoommatesScreen() {
  const { roommates: contextRoommates, hydratedAt, deleteRoommate } = useApp();
  const { token } = useAuth();
  const [modalVisible, setModalVisible] = useState(false);

  // Real API Request Handler dengan try-catch-finally, timeout, dan offline handling otomatis
  const fetchRoommatesApi = useCallback(async (): Promise<Roommate[]> => {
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
      const response = await ApiService.getRoommates(token);

      // 4. Validasi respon server & status code (4xx / 5xx)
      if (!response.success || !response.data) {
        throw new HttpError(
          response.statusCode || 500,
          response.statusCode === 401 ? 'Unauthorized' : 'Error',
          response.error || 'Gagal memuat data penghuni kos dari server RuangKos.'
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
    data: fetchedRoommates,
    loading,
    error: apiError,
    isOffline,
    uiState,
    retry,
    execute: refetch,
  } = useApiState<Roommate[]>(fetchRoommatesApi, {
    autoFetch: true,
    checkIsEmpty: (data) => !data || data.length === 0,
  });

  const activeRoommates = useMemo(
    () => (hydratedAt ? contextRoommates : fetchedRoommates || contextRoommates),
    [contextRoommates, fetchedRoommates, hydratedAt]
  );

  // Sort roommates by score (leaderboard) - memoized
  const sortedRoommates = useMemo(
    () => [...activeRoommates].sort((a, b) => b.score - a.score),
    [activeRoommates]
  );
  const topWinner = sortedRoommates[0];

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
        {/* Page Title */}
        <View style={styles.topSection}>
          <Text style={styles.pageTitle}>Penghuni Kos 👥</Text>
          <Text style={styles.pageSub}>Daftar anak kos dan papan peringkat rajin piket bulan ini.</Text>
        </View>

        {/* Centralized ApiStateView Handling 5 UI States Secara Otomatis */}
        <ApiStateView
          uiState={uiState}
          error={apiError}
          isOffline={isOffline}
          onRetry={retry}
          loadingMessage="Memuat daftar penghuni... Mohon tunggu sebentar"
          emptyTitle="Belum Ada Penghuni Kos"
          emptyMessage="Data penghuni kos saat ini masih kosong di server RuangKos."
          emptyIcon="people-outline"
          onEmptyAction={refetch}
          emptyActionLabel="Segarkan Data"
        >
          {/* Top Leader Hero Card */}
          {topWinner && (
            <View style={styles.heroLeaderCard}>
              <View style={styles.heroLeft}>
                <View style={styles.crownBadge}>
                  <Ionicons name="trophy" size={20} color="#FFD700" />
                </View>
                <View>
                  <Text style={styles.heroLabel}>👑 Pahlawan Kebersihan</Text>
                  <Text style={styles.heroWinnerName}>{topWinner.name}</Text>
                  <Text style={styles.heroSub}>{topWinner.score} Poin • {topWinner.tasksCompletedCount} Tugas Selesai</Text>
                </View>
              </View>
            </View>
          )}

          {/* Header Row with Add Button */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>🏆 Leaderboard Rajin Piket</Text>
            <Pressable 
              onPress={() => setModalVisible(true)}
              style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
            >
              <Ionicons name="person-add-outline" size={16} color={COLORS.primary} style={{ marginRight: 4 }} />
              <Text style={styles.addBtnText}>Penghuni Baru</Text>
            </Pressable>
          </View>

          {/* Roommates List */}
          {sortedRoommates.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={42} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>Belum Ada Penghuni Kos</Text>
              <Text style={styles.emptySub}>Klik tombol di atas untuk menambah teman sekamar.</Text>
            </View>
          ) : (
            sortedRoommates.map((r, index) => (
              <RoommateCard
                key={r.id}
                roommate={r}
                rank={index + 1}
                onDelete={deleteRoommate}
              />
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
        <Ionicons name="person-add" size={24} color="#FFFFFF" />
      </Pressable>

      <AddRoommateModal 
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
  heroLeaderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    ...SHADOWS.medium,
  },
  heroLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  crownBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#D97706',
  },
  heroWinnerName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 2,
  },
  heroSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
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
