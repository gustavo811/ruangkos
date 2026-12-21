import React, { useState, useCallback, useMemo } from 'react';
import { 
  StyleSheet, Text, View, ScrollView, FlatList, Pressable, TextInput, RefreshControl 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../../components/Header';
import { TaskCard } from '../../components/TaskCard';
import { AddTaskModal } from '../../components/AddTaskModal';
import { ApiStateView } from '../../components/ui/ApiStateView';
import { AsyncTodoList } from '../../components/AsyncTodoList';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useApiState } from '../../hooks/useApiState';
import { ApiService } from '../../services/apiService';
import { HttpError, OfflineError, TimeoutError } from '../../services/reliableApiClient';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { Task, TaskCategory } from '../../types';

export default function ChecklistScreen() {
  const { token } = useAuth();
  const { tasks: contextTasks, hydratedAt } = useApp();
  const [viewMode, setViewMode] = useState<'async_api' | 'kos_local'>('async_api');
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'pending' | 'completed'>('semua');
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'semua'>('semua');

  // Real API Request Handler dengan try-catch-finally, timeout, dan offline handling otomatis
  const fetchTasksApi = useCallback(async (): Promise<Task[]> => {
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
      const response = await ApiService.getTasks(token);

      // 4. Validasi respon server & status code (4xx / 5xx)
      if (!response.success) {
        throw new HttpError(
          response.statusCode || 500,
          response.statusCode === 401 ? 'Unauthorized' : 'Error',
          response.error || 'Gagal memuat daftar tugas dari server RuangKos.'
        );
      }

      // 5. Kembalikan data tugas (jika array kosong [], useApiState otomatis masuk ke Empty State)
      return response.data || [];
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
      // 6. Selalu bersihkan timer timeout di blok finally
      clearTimeout(timeoutId);
    }
  }, [token]);

  // Hook mengelola 5 UI States (Loading, Success, Error, Empty, Offline)
  const {
    data: loadedTasks,
    loading,
    error: apiError,
    isOffline,
    uiState,
    retry,
    execute: refetch,
  } = useApiState<Task[]>(fetchTasksApi, {
    autoFetch: true,
    checkIsEmpty: (data) => !data || data.length === 0,
  });

  const activeTaskList = useMemo(
    () => (hydratedAt ? contextTasks : loadedTasks || contextTasks),
    [contextTasks, hydratedAt, loadedTasks]
  );

  const categories = useMemo<{ key: TaskCategory | 'semua'; label: string; icon: string }[]>(
    () => [
      { key: 'semua', label: 'Semua Area', icon: 'apps-outline' },
      { key: 'kamar_mandi', label: 'Kamar Mandi', icon: 'water-outline' },
      { key: 'dapur', label: 'Dapur', icon: 'restaurant-outline' },
      { key: 'ruang_tamu', label: 'Ruang Tamu', icon: 'home-outline' },
      { key: 'sampah', label: 'Sampah', icon: 'trash-outline' },
      { key: 'halaman', label: 'Halaman', icon: 'leaf-outline' },
    ],
    []
  );

  // Memoized Filter Tasks (Task 02 - avoid recalculating on unrelated renders)
  const filteredTasks = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return activeTaskList.filter((t) => {
      const matchesSearch =
        t.title.toLowerCase().includes(query) ||
        t.notes?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'semua'
          ? true
          : statusFilter === 'completed'
            ? t.isCompleted
            : !t.isCompleted;

      const matchesCategory = categoryFilter === 'semua' ? true : t.category === categoryFilter;

      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [activeTaskList, categoryFilter, searchQuery, statusFilter]);

  const { pendingTotalCount, completedTotalCount } = useMemo(() => {
    const done = activeTaskList.filter((t) => t.isCompleted).length;
    return {
      completedTotalCount: done,
      pendingTotalCount: activeTaskList.length - done,
    };
  }, [activeTaskList]);

  const completedCount = useMemo(
    () => filteredTasks.filter((t) => t.isCompleted).length,
    [filteredTasks]
  );
  const totalCount = filteredTasks.length;

  const taskKeyExtractor = useCallback((item: Task) => item.id, []);
  const renderTaskItem = useCallback(({ item }: { item: Task }) => <TaskCard task={item} />, []);

  return (
    <View style={styles.container}>
      <Header />

      {/* Mode Selector Tabs (Week 8 REST API vs Checklist Kos) */}
      <View style={styles.modeTabsWrapper}>
        <Pressable
          onPress={() => setViewMode('async_api')}
          style={[styles.modeTabButton, viewMode === 'async_api' && styles.modeTabButtonActive]}
        >
          <Ionicons 
            name="cloud-outline" 
            size={16} 
            color={viewMode === 'async_api' ? '#FFFFFF' : COLORS.textSecondary} 
            style={{ marginRight: 6 }} 
          />
          <Text style={[styles.modeTabText, viewMode === 'async_api' && styles.modeTabTextActive]}>
            Todo Async API (Week 8)
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setViewMode('kos_local')}
          style={[styles.modeTabButton, viewMode === 'kos_local' && styles.modeTabButtonActive]}
        >
          <Ionicons 
            name="list-outline" 
            size={16} 
            color={viewMode === 'kos_local' ? '#FFFFFF' : COLORS.textSecondary} 
            style={{ marginRight: 6 }} 
          />
          <Text style={[styles.modeTabText, viewMode === 'kos_local' && styles.modeTabTextActive]}>
            Checklist Kos
          </Text>
        </Pressable>
      </View>

      {viewMode === 'async_api' ? (
        <View style={styles.asyncContainer}>
          <AsyncTodoList />
        </View>
      ) : (
        <>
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
              <Text style={styles.pageTitle}>Checklist Kebersihan 🧹</Text>
              <Text style={styles.pageSub}>Tandai tugas yang sudah selesai dikerjakan anak kos.</Text>
            </View>

            {/* Centralized ApiStateView Handling 5 UI States Secara Otomatis */}
            <ApiStateView
              uiState={uiState}
              error={apiError}
              isOffline={isOffline}
              onRetry={retry}
              loadingMessage="Memuat data... Mohon tunggu sebentar"
              emptyTitle="Belum Ada Tugas Kebersihan"
              emptyMessage="Data tugas kebersihan saat ini masih kosong di server RuangKos."
              onEmptyAction={refetch}
              emptyActionLabel="Segarkan Data"
            >
              {/* Search Bar */}
              <View style={styles.searchContainer}>
                <Ionicons name="search" size={18} color={COLORS.textMuted} style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Cari tugas kebersihan..."
                  placeholderTextColor={COLORS.textMuted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchQuery !== '' && (
                  <Pressable onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                  </Pressable>
                )}
              </View>

              {/* Status Filter Tabs */}
              <View style={styles.statusTabsRow}>
                <Pressable
                  onPress={() => setStatusFilter('semua')}
                  style={[styles.statusTab, statusFilter === 'semua' && styles.statusTabActive]}
                >
                  <Text style={[styles.statusTabText, statusFilter === 'semua' && styles.statusTabTextActive]}>
                    Semua ({activeTaskList.length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setStatusFilter('pending')}
                  style={[styles.statusTab, statusFilter === 'pending' && styles.statusTabActive]}
                >
                  <Text style={[styles.statusTabText, statusFilter === 'pending' && styles.statusTabTextActive]}>
                    Belum Selesai ({pendingTotalCount})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setStatusFilter('completed')}
                  style={[styles.statusTab, statusFilter === 'completed' && styles.statusTabActive]}
                >
                  <Text style={[styles.statusTabText, statusFilter === 'completed' && styles.statusTabTextActive]}>
                    Selesai ({completedTotalCount})
                  </Text>
                </Pressable>
              </View>

              {/* Category Horizontal Filter Pills */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScrollView}>
                {categories.map(cat => (
                  <Pressable
                    key={cat.key}
                    onPress={() => setCategoryFilter(cat.key)}
                    style={[
                      styles.catPill,
                      categoryFilter === cat.key && styles.catPillActive,
                    ]}
                  >
                    <Ionicons 
                      name={cat.icon as any} 
                      size={14} 
                      color={categoryFilter === cat.key ? '#FFFFFF' : COLORS.textSecondary} 
                      style={{ marginRight: 6 }}
                    />
                    <Text 
                      style={[
                        styles.catPillText, 
                        categoryFilter === cat.key && styles.catPillTextActive
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              {/* Counter Summary */}
              <View style={styles.summaryBar}>
                <Text style={styles.summaryText}>
                  Menampilkan <Text style={styles.summaryHighlight}>{totalCount}</Text> Tugas ({completedCount} Selesai)
                </Text>
              </View>

              {/* Task Cards List (Efficient FlatList Rendering) */}
              {filteredTasks.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="clipboard-outline" size={48} color={COLORS.textMuted} />
                  <Text style={styles.emptyTitle}>Tidak Ada Tugas Ditemukan</Text>
                  <Text style={styles.emptySub}>Coba ganti filter kata kunci atau kata pencarian Anda.</Text>
                </View>
              ) : (
                <FlatList
                  data={filteredTasks}
                  keyExtractor={taskKeyExtractor}
                  renderItem={renderTaskItem}
                  scrollEnabled={false}
                  initialNumToRender={8}
                  maxToRenderPerBatch={8}
                  windowSize={5}
                  removeClippedSubviews
                />
              )}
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
        </>
      )}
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
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  statusTabsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 4,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  statusTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: RADIUS.md,
  },
  statusTabActive: {
    backgroundColor: COLORS.primary,
  },
  statusTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  statusTabTextActive: {
    color: '#FFFFFF',
  },
  catScrollView: {
    marginBottom: SPACING.md,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    marginRight: 8,
  },
  catPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  catPillTextActive: {
    color: '#FFFFFF',
  },
  summaryBar: {
    marginBottom: SPACING.md,
  },
  summaryText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  summaryHighlight: {
    fontWeight: '800',
    color: COLORS.primary,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 12,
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
  modeTabsWrapper: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.sm,
    marginBottom: SPACING.md,
    borderRadius: RADIUS.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  modeTabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  modeTabButtonActive: {
    backgroundColor: COLORS.primary,
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modeTabTextActive: {
    color: '#FFFFFF',
  },
  asyncContainer: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
  },
});
