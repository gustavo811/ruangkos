import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { TodoAsyncService, AsyncTodo } from '../services/todoAsyncService';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { classifyAppError } from '../utils/errorHandler';
import { APP_CONFIG } from '../config/env';

interface TodoRowProps {
  todo: AsyncTodo;
  isUpdating: boolean;
  isDeleting: boolean;
  onToggle: (todo: AsyncTodo) => void;
  onDelete: (todo: AsyncTodo) => void;
}

const AsyncTodoRow = React.memo<TodoRowProps>(function AsyncTodoRow({
  todo,
  isUpdating,
  isDeleting,
  onToggle,
  onDelete,
}) {
  return (
    <View style={[styles.todoCard, todo.completed && styles.todoCardCompleted]}>
      <Pressable
        onPress={() => onToggle(todo)}
        disabled={isUpdating || isDeleting}
        style={styles.checkboxTouchable}
        hitSlop={8}
      >
        <View style={[styles.checkbox, todo.completed && styles.checkboxChecked]}>
          {isUpdating ? (
            <ActivityIndicator size="small" color={todo.completed ? '#FFFFFF' : COLORS.primary} />
          ) : todo.completed ? (
            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
          ) : null}
        </View>
      </Pressable>

      <View style={styles.todoInfo}>
        <View style={styles.categoryRow}>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryBadgeText}>{todo.category || 'Piket'}</Text>
          </View>
          <Text style={styles.apiIdBadge}>ID #{todo.id}</Text>
          {todo.completed && (
            <View style={styles.completedBadge}>
              <Text style={styles.completedBadgeText}>Selesai</Text>
            </View>
          )}
        </View>

        <Text style={[styles.todoTitle, todo.completed && styles.todoTitleCompleted]}>
          {todo.title}
        </Text>

        {todo.originalApiTitle && todo.originalApiTitle !== todo.title && (
          <Text style={styles.originalApiText}>API: {todo.originalApiTitle}</Text>
        )}
      </View>

      <Pressable
        onPress={() => onDelete(todo)}
        disabled={isUpdating || isDeleting}
        style={({ pressed }) => [styles.deleteButton, pressed && styles.deleteButtonPressed]}
        hitSlop={8}
      >
        {isDeleting ? (
          <ActivityIndicator size="small" color={COLORS.danger} />
        ) : (
          <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
        )}
      </Pressable>
    </View>
  );
});

const PAGE_SIZE = 5;

export const AsyncTodoList: React.FC = () => {
  // 01 & 02: State untuk data API, Pagination, dan Loading Indicator
  const [todos, setTodos] = useState<AsyncTodo[]>([]);
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // 03: State untuk form input penambahan tugas baru
  const [newTodoTitle, setNewTodoTitle] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // 04: State untuk tracking update status (PATCH) dan delete
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const reloadAbortRef = useRef<AbortController | null>(null);

  /**
   * 01. TAMPILKAN DATA API (GET dengan fetch & async/await)
   * Dipanggil saat komponen dimuat melalui useEffect(), dengan AbortController cleanup.
   */
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    TodoAsyncService.getTodos(10, controller.signal)
      .then((data) => {
        if (isMounted) {
          setTodos(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (isMounted) {
          const handled = classifyAppError(err, 'AsyncTodoList:Load');
          setError(handled.userMessage);
          setLoading(false);
          Alert.alert(
            handled.userTitle,
            `${handled.userMessage}\n\nKode: ${handled.code}`,
            [{ text: 'OK' }]
          );
        }
      });

    return () => {
      isMounted = false;
      controller.abort();
      reloadAbortRef.current?.abort();
    };
  }, []);

  /**
   * 06. REFRESH DATA (Fungsi Reload)
   */
  const handleReload = useCallback(async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    reloadAbortRef.current?.abort();
    const controller = new AbortController();
    reloadAbortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const data = await TodoAsyncService.getTodos(10, controller.signal);
      setTodos(data);
      setVisibleLimit(PAGE_SIZE);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const handled = classifyAppError(err, 'AsyncTodoList:Reload');
      setError(handled.userMessage);
      Alert.alert(handled.userTitle, `${handled.userMessage}\n\nKode: ${handled.code}`, [{ text: 'OK' }]);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  /**
   * 03. MENAMBAHKAN TODO (Metode POST)
   * Mengirim data baru dari input teks ke REST API
   */
  const handleAddTodo = async () => {
    const trimmedTitle = newTodoTitle.trim();
    if (!trimmedTitle) {
      Alert.alert('Perhatian', 'Silakan ketik nama tugas kebersihan terlebih dahulu.');
      return;
    }

    try {
      setIsSubmitting(true);
      // Kirim POST ke https://jsonplaceholder.typicode.com/todos
      const createdTodo = await TodoAsyncService.createTodo(trimmedTitle, 'Tugas Tambahan');

      // Update state lokal secara dinamis
      setTodos((prev) => [createdTodo, ...prev]);
      setNewTodoTitle('');

      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      Alert.alert(
        'Tugas Berhasil Ditambahkan! 🧹',
        `Tugas "${createdTodo.title}" berhasil disimpan ke server melalui HTTP POST (Status: 201 Created).`
      );
    } catch (err: unknown) {
      const handled = classifyAppError(err, 'AsyncTodoList:Create');
      Alert.alert(handled.userTitle, handled.userMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * 04. UBAH STATUS TUGAS (Metode PATCH)
   * Toggle centang tugas selesai/belum selesai secara dinamis melalui server
   */
  const handleToggleTodo = useCallback(async (todo: AsyncTodo) => {
    const nextCompletedState = !todo.completed;
    setUpdatingId(todo.id);

    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}

      // Kirim PATCH ke https://jsonplaceholder.typicode.com/todos/:id
      await TodoAsyncService.updateTodoStatus(todo.id, nextCompletedState);

      // Perbarui state secara dinamis
      setTodos((prev) =>
        prev.map((item) =>
          item.id === todo.id ? { ...item, completed: nextCompletedState } : item
        )
      );
    } catch (err: unknown) {
      const handled = classifyAppError(err, 'AsyncTodoList:Patch');
      Alert.alert(handled.userTitle, handled.userMessage);
    } finally {
      setUpdatingId(null);
    }
  }, []);

  /**
   * OPERASI TAMBAHAN: HAPUS TUGAS (Metode DELETE)
   */
  const handleDeleteTodo = useCallback((todo: AsyncTodo) => {
    Alert.alert(
      'Hapus Tugas Piket',
      `Hapus tugas "${todo.title}" dari server REST API?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeletingId(todo.id);
              await TodoAsyncService.deleteTodo(todo.id);

              setTodos((prev) => prev.filter((item) => item.id !== todo.id));

              try {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              } catch {}
            } catch (err: unknown) {
              const handled = classifyAppError(err, 'AsyncTodoList:Delete');
              Alert.alert(handled.userTitle, handled.userMessage);
            } finally {
              setDeletingId(null);
            }
          },
        },
      ]
    );
  }, []);

  const completedCount = useMemo(() => todos.filter((t) => t.completed).length, [todos]);
  const paginatedTodos = useMemo(() => todos.slice(0, visibleLimit), [todos, visibleLimit]);
  const hasMore = visibleLimit < todos.length;

  const keyExtractor = useCallback((item: AsyncTodo) => String(item.id), []);

  const renderTodoItem = useCallback(
    ({ item }: { item: AsyncTodo }) => (
      <AsyncTodoRow
        todo={item}
        isUpdating={updatingId === item.id}
        isDeleting={deletingId === item.id}
        onToggle={handleToggleTodo}
        onDelete={handleDeleteTodo}
      />
    ),
    [deletingId, handleDeleteTodo, handleToggleTodo, updatingId]
  );

  return (
    <View style={styles.container}>
      {/* 1. REST API Info Banner */}
      <View style={styles.apiBanner}>
        <View style={styles.apiBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.apiBadgeText}>REST API Async • Week 8</Text>
        </View>
        <Text style={styles.apiUrlText}>
          Host ({APP_CONFIG.appEnv}): <Text style={styles.apiUrlBold}>{APP_CONFIG.todosApiUrl}</Text>
        </Text>
        <Text style={styles.apiSubtitle}>
          Mendukung penuh operasi asinkron: GET, POST, PATCH & DELETE
        </Text>
      </View>

      {/* 2. Form Input Menambahkan Todo (03. POST) */}
      <View style={styles.inputCard}>
        <Text style={styles.inputCardLabel}>Tambah Tugas Kebersihan Kos (POST):</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.textInput}
            placeholder="Tugas baru (cth: Beli galon, sapu lorong)..."
            placeholderTextColor={COLORS.textMuted}
            value={newTodoTitle}
            onChangeText={setNewTodoTitle}
            onSubmitEditing={handleAddTodo}
            returnKeyType="done"
            editable={!isSubmitting}
          />
          <Pressable
            onPress={handleAddTodo}
            disabled={isSubmitting || !newTodoTitle.trim()}
            style={({ pressed }) => [
              styles.addButton,
              (!newTodoTitle.trim() || isSubmitting) && styles.addButtonDisabled,
              pressed && styles.addButtonPressed,
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="add" size={18} color="#FFFFFF" style={{ marginRight: 2 }} />
                <Text style={styles.addButtonText}>Tambah</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {/* 3. Baris Statistik & Tombol Reload (06. Refresh Data) */}
      <View style={styles.actionBar}>
        <View style={styles.statPill}>
          <Ionicons name="checkbox-outline" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
          <Text style={styles.statPillText}>
            <Text style={styles.statBold}>{completedCount}</Text> dari <Text style={styles.statBold}>{todos.length}</Text> Selesai
          </Text>
        </View>

        {/* 06. Tombol Reload */}
        <Pressable
          onPress={handleReload}
          disabled={loading || isRefreshing}
          style={({ pressed }) => [
            styles.reloadButton,
            pressed && styles.reloadButtonPressed,
          ]}
        >
          <Ionicons
            name="refresh"
            size={16}
            color={COLORS.primary}
            style={{ marginRight: 4 }}
          />
          <Text style={styles.reloadButtonText}>Reload API</Text>
        </Pressable>
      </View>

      {/* 4. Area Konten / Daftar Tugas */}
      {/* 02. Loading Indicator saat pertama kali memuat data */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Mengambil data dari REST API...</Text>
          <Text style={styles.loadingSub}>GET https://jsonplaceholder.typicode.com/todos?_limit=10</Text>
        </View>
      ) : error ? (
        // 05. Tampilan Error Handling
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle-outline" size={44} color={COLORS.danger} />
          <Text style={styles.errorTitle}>Koneksi API Gagal</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={handleReload} style={styles.retryButton}>
            <Ionicons name="refresh" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.retryButtonText}>Coba Ambil Ulang</Text>
          </Pressable>
        </View>
      ) : todos.length === 0 ? (
        // Tampilan Kosong
        <View style={styles.emptyContainer}>
          <Ionicons name="file-tray-outline" size={48} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Belum Ada Tugas di Server</Text>
          <Text style={styles.emptySub}>Gunakan form di atas untuk menambahkan tugas baru via POST.</Text>
          <Pressable onPress={handleReload} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Muat Ulang dari API</Text>
          </Pressable>
        </View>
      ) : (
        // 01 & 04. Daftar Tugas Interaktif via FlatList + Pagination (Efficient List Rendering)
        <FlatList
          data={paginatedTodos}
          keyExtractor={keyExtractor}
          renderItem={renderTodoItem}
          style={styles.todoListScroll}
          contentContainerStyle={styles.todoListContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={5}
          maxToRenderPerBatch={5}
          windowSize={5}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                void handleReload();
              }}
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
          ListFooterComponent={
            hasMore ? (
              <Pressable
                onPress={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                style={styles.loadMoreBtn}
              >
                <Ionicons name="chevron-down-circle-outline" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
                <Text style={styles.loadMoreText}>
                  Muat Lebih Banyak ({todos.length - paginatedTodos.length} lagi)
                </Text>
              </Pressable>
            ) : (
              <View style={{ height: 20 }} />
            )
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  apiBanner: {
    backgroundColor: '#EEF2FF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  apiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.success,
    marginRight: 6,
  },
  apiBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
    letterSpacing: 0.3,
  },
  apiUrlText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  apiUrlBold: {
    fontFamily: 'monospace',
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 11,
  },
  apiSubtitle: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  inputCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  inputCardLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textInput: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    marginRight: SPACING.sm,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
  },
  addButtonDisabled: {
    backgroundColor: COLORS.textMuted,
    opacity: 0.6,
  },
  addButtonPressed: {
    opacity: 0.8,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  statPillText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  statBold: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  reloadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  reloadButtonPressed: {
    backgroundColor: '#F3F0FF',
  },
  reloadButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  loadingContainer: {
    paddingVertical: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  loadingSub: {
    marginTop: 4,
    fontSize: 11,
    color: COLORS.textMuted,
    fontFamily: 'monospace',
  },
  errorContainer: {
    paddingVertical: 40,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.danger,
    marginTop: 8,
  },
  errorText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 8,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  todoListScroll: {
    flex: 1,
  },
  todoListContent: {
    paddingBottom: 20,
  },
  todoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  todoCardCompleted: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.85,
  },
  checkboxTouchable: {
    marginRight: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  todoInfo: {
    flex: 1,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  categoryBadge: {
    backgroundColor: '#F3F0FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    marginRight: 6,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
  },
  apiIdBadge: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    marginRight: 6,
  },
  completedBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
  },
  completedBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.success,
  },
  todoTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    lineHeight: 20,
  },
  todoTitleCompleted: {
    textDecorationLine: 'line-through',
    color: COLORS.textMuted,
  },
  originalApiText: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    marginTop: 2,
  },
  deleteButton: {
    padding: 8,
    borderRadius: RADIUS.sm,
    marginLeft: 8,
  },
  deleteButtonPressed: {
    backgroundColor: '#FEE2E2',
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: RADIUS.md,
    paddingVertical: 11,
    marginTop: 6,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  loadMoreText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
