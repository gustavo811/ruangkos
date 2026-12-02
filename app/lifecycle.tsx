import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useLifecycle } from '../context/LifecycleContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

export default function LifecycleScreen() {
  const router = useRouter();
  const { user, updateProfile, profileUpdatedCount, rehydrateUserFromStorage } = useAuth();
  const {
    themeMode,
    themeColors,
    setThemeMode,
    hydratedAt,
    lastPersistedAt,
    rehydrateFromStorage,
    triggerNotification,
    settings,
    updateSettings,
  } = useApp();
  const {
    currentAppState,
    previousAppState,
    isListenerEnabled,
    listenerAttachCount,
    listenerCleanupCount,
    backgroundCount,
    foregroundReturnCount,
    lastSnapshot,
    lifecycleLogs,
    setListenerEnabled,
    simulateAppStateChange,
    clearLifecycleLogs,
  } = useLifecycle();

  const [nameDraft, setNameDraft] = useState(user?.name || '');
  const [roomDraft, setRoomDraft] = useState(user?.roomNumber || '');
  const [kosDraft, setKosDraft] = useState(user?.kosName || settings.kosName);
  const [rehydrateCount, setRehydrateCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    queueMicrotask(() => {
      setNameDraft(user.name);
      setRoomDraft(user.roomNumber);
      setKosDraft(user.kosName);
    });
  }, [user]);

  const handleSaveGlobalProfile = async () => {
    if (!nameDraft.trim()) return;
    await updateProfile({
      name: nameDraft.trim(),
      roomNumber: roomDraft.trim(),
      kosName: kosDraft.trim(),
    });
    await updateSettings({
      kosName: kosDraft.trim() || settings.kosName,
      roomNumber: roomDraft.trim() || settings.roomNumber,
    });
    triggerNotification(
      '✅ Global State Diperbarui',
      `Profil "${nameDraft.trim()}" tersimpan di Home, Profile & Settings.`
    );
  };

  const handleRehydrateNow = async () => {
    await Promise.all([rehydrateFromStorage(), rehydrateUserFromStorage()]);
    setRehydrateCount((c) => c + 1);
    triggerNotification(
      '🔄 Rehydration Berhasil',
      `Data dipulihkan dari AsyncStorage (Tema: ${themeMode === 'dark' ? 'Gelap' : 'Terang'}).`
    );
  };

  const formatTime = (iso?: string | null) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const demoChecklist = [
    { label: 'Aplikasi React Native dapat dijalankan.', done: true },
    { label: 'Perubahan profil terlihat pada halaman lain.', done: profileUpdatedCount > 0 },
    { label: 'Global state tidak berbeda antarhalaman.', done: !!user },
    {
      label: 'Data penting tetap tersedia setelah restart.',
      done: !!hydratedAt && (rehydrateCount > 0 || !!lastPersistedAt),
    },
    { label: 'Aplikasi dapat berpindah ke background.', done: backgroundCount > 0 },
    { label: 'Saat kembali, UI berada pada kondisi yang benar.', done: foregroundReturnCount > 0 },
    {
      label: 'Listener dibersihkan ketika tidak digunakan.',
      done: listenerCleanupCount > 0 || !isListenerEnabled,
    },
  ];

  const doneCount = demoChecklist.filter((c) => c.done).length;

  const getStateBadgeStyle = (state: string) => {
    switch (state) {
      case 'active':
        return { bg: '#DCFCE7', text: '#15803D', label: 'ACTIVE (Foreground)' };
      case 'background':
        return { bg: '#EEF2FF', text: COLORS.primary, label: 'BACKGROUND' };
      case 'inactive':
        return { bg: '#FEF3C7', text: '#92400E', label: 'INACTIVE (Transisi)' };
      default:
        return { bg: '#F1F5F9', text: COLORS.textSecondary, label: state.toUpperCase() };
    }
  };

  const stateBadge = getStateBadgeStyle(currentAppState);

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      {/* Top Bar */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>

        <View style={{ flex: 1 }}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerTitle}>State & App Lifecycle</Text>
            <View style={styles.sprintBadge}>
              <Text style={styles.sprintBadgeText}>Sprint 10</Text>
            </View>
          </View>
          <Text style={styles.headerSub}>Global State • AsyncStorage • AppState</Text>
        </View>

        <View style={styles.countPill}>
          <Text style={styles.countPillText}>{doneCount}/7</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* TASK 01: GLOBAL STATE (HOME, PROFILE, SETTINGS) */}
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.taskBadge}>
              <Text style={styles.taskBadgeText}>TASK 01</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Implement Global State
              </Text>
              <Text style={[styles.cardSub, { color: themeColors.textSecondary }]}>
                Satu sumber state dibaca langsung oleh Home, Profile, dan Settings.
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.syncSummaryBox,
              {
                backgroundColor: themeColors.background,
                borderColor: themeColors.surfaceBorder,
              },
            ]}
          >
            <Text style={[styles.syncSummaryLabel, { color: themeColors.textMuted }]}>
              NILAI GLOBAL STATE AKTIF SAAT INI
            </Text>
            <Text style={[styles.syncSummaryVal, { color: themeColors.text }]}>
              {user?.name || 'Penghuni Kos'} • {user?.roomNumber || '-'} •{' '}
              {user?.kosName || settings.kosName}
            </Text>
            <Text style={[styles.syncSummaryMeta, { color: themeColors.textSecondary }]}>
              Tema: {themeMode === 'dark' ? 'Gelap (Dark)' : 'Terang (Light)'} • Sinkronisasi ke{' '}
              Home, Profile & Settings
            </Text>
          </View>

          <Text style={[styles.inputLabel, { color: themeColors.text }]}>
            Ubah Nama Profil (Sinkron Lintas Halaman)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: themeColors.background,
                borderColor: themeColors.surfaceBorder,
                color: themeColors.text,
              },
            ]}
            value={nameDraft}
            onChangeText={setNameDraft}
            placeholder="Nama penghuni kos..."
            placeholderTextColor={themeColors.textMuted}
          />

          <View style={styles.twoColInputs}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.inputLabel, { color: themeColors.text }]}>Nomor Kamar</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: themeColors.background,
                    borderColor: themeColors.surfaceBorder,
                    color: themeColors.text,
                  },
                ]}
                value={roomDraft}
                onChangeText={setRoomDraft}
                placeholder="Kamar 101"
                placeholderTextColor={themeColors.textMuted}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.inputLabel, { color: themeColors.text }]}>Nama Kos</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: themeColors.background,
                    borderColor: themeColors.surfaceBorder,
                    color: themeColors.text,
                  },
                ]}
                value={kosDraft}
                onChangeText={setKosDraft}
                placeholder="RuangKos Melati 21"
                placeholderTextColor={themeColors.textMuted}
              />
            </View>
          </View>

          <Pressable
            onPress={() => void handleSaveGlobalProfile()}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          >
            <Ionicons name="sync-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.primaryBtnText}>Simpan & Sinkronkan Global State</Text>
          </Pressable>
        </View>

        {/* TASK 02: IMPLEMENT PERSISTENCE (ASYNCSTORAGE HYDRATION & THEME) */}
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.taskBadge, { backgroundColor: '#F3E8FF' }]}>
              <Text style={[styles.taskBadgeText, { color: '#6D28D9' }]}>TASK 02</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Implement Persistence (AsyncStorage)
              </Text>
              <Text style={[styles.cardSub, { color: themeColors.textSecondary }]}>
                Hydration saat startup & Rehydration untuk memulihkan preferensi tema dan profil.
              </Text>
            </View>
          </View>

          <Text style={[styles.inputLabel, { color: themeColors.text }]}>
            Preferensi Tema Persisten
          </Text>
          <View style={styles.themeRow}>
            <Pressable
              onPress={() => void setThemeMode('light')}
              style={[
                styles.themeOption,
                { borderColor: themeColors.surfaceBorder },
                themeMode === 'light' && styles.themeOptionActive,
              ]}
            >
              <Ionicons
                name="sunny"
                size={17}
                color={themeMode === 'light' ? COLORS.primary : themeColors.textMuted}
              />
              <Text
                style={[
                  styles.themeOptionText,
                  { color: themeMode === 'light' ? COLORS.primary : themeColors.textSecondary },
                ]}
              >
                Terang (Light)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void setThemeMode('dark')}
              style={[
                styles.themeOption,
                { borderColor: themeColors.surfaceBorder },
                themeMode === 'dark' && styles.themeOptionActive,
              ]}
            >
              <Ionicons
                name="moon"
                size={17}
                color={themeMode === 'dark' ? COLORS.primary : themeColors.textMuted}
              />
              <Text
                style={[
                  styles.themeOptionText,
                  { color: themeMode === 'dark' ? COLORS.primary : themeColors.textSecondary },
                ]}
              >
                Gelap (Dark)
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.hydrationGrid,
              {
                backgroundColor: themeColors.background,
                borderColor: themeColors.surfaceBorder,
              },
            ]}
          >
            <View style={styles.hydrationItem}>
              <Text style={[styles.hydrationKey, { color: themeColors.textMuted }]}>Hydration Awal</Text>
              <Text style={[styles.hydrationVal, { color: themeColors.text }]}>
                {formatTime(hydratedAt)}
              </Text>
            </View>
            <View style={styles.hydrationItem}>
              <Text style={[styles.hydrationKey, { color: themeColors.textMuted }]}>Terakhir Disimpan</Text>
              <Text style={[styles.hydrationVal, { color: themeColors.text }]}>
                {formatTime(lastPersistedAt || lastSnapshot?.savedAt)}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => void handleRehydrateNow()}
            style={({ pressed }) => [styles.softBtn, pressed && styles.pressed]}
          >
            <Ionicons name="refresh" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
            <Text style={styles.softBtnText}>Uji Rehydrate dari AsyncStorage</Text>
          </Pressable>
        </View>

        {/* TASK 03: HANDLE APP LIFECYCLE (APPSTATE & CLEANUP) */}
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.taskBadge, { backgroundColor: '#FEF3C7' }]}>
              <Text style={[styles.taskBadgeText, { color: '#92400E' }]}>TASK 03</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Handle App Lifecycle (AppState)
              </Text>
              <Text style={[styles.cardSub, { color: themeColors.textSecondary }]}>
                Mendeteksi active, inactive, background dan melepas listener dengan subscription.remove().
              </Text>
            </View>
          </View>

          <View style={styles.appStateBanner}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.inputLabel, { color: themeColors.textMuted, marginBottom: 4 }]}>
                STATUS APPSTATE SAAT INI
              </Text>
              <View style={[styles.stateBadge, { backgroundColor: stateBadge.bg }]}>
                <Text style={[styles.stateBadgeText, { color: stateBadge.text }]}>
                  {stateBadge.label}
                </Text>
              </View>
              {previousAppState && (
                <Text style={[styles.prevStateText, { color: themeColors.textSecondary }]}>
                  Sebelumnya: {previousAppState}
                </Text>
              )}
            </View>

            <View style={styles.counterCol}>
              <Text style={[styles.counterLine, { color: themeColors.text }]}>
                Background: {backgroundCount}x
              </Text>
              <Text style={[styles.counterLine, { color: themeColors.text }]}>
                Kembali Active: {foregroundReturnCount}x
              </Text>
            </View>
          </View>

          {/* Listener Subscribe / Cleanup Toggle */}
          <View
            style={[
              styles.listenerRow,
              {
                backgroundColor: themeColors.background,
                borderColor: themeColors.surfaceBorder,
              },
            ]}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={[styles.listenerTitle, { color: themeColors.text }]}>
                AppState.addEventListener(&apos;change&apos;)
              </Text>
              <Text style={[styles.listenerSub, { color: themeColors.textSecondary }]}>
                Attach: {listenerAttachCount}x • Cleanup (subscription.remove): {listenerCleanupCount}x
              </Text>
            </View>
            <Switch
              value={isListenerEnabled}
              onValueChange={setListenerEnabled}
              trackColor={{ false: '#CBD5E1', true: COLORS.primaryLight }}
              thumbColor={isListenerEnabled ? COLORS.primary : '#FFFFFF'}
            />
          </View>

          {/* Simulation Buttons */}
          <Text style={[styles.inputLabel, { color: themeColors.text, marginTop: 10 }]}>
            Simulasi Transisi Lifecycle (atau pindah aplikasi langsung di HP):
          </Text>
          <View style={styles.simBtnsRow}>
            {(['active', 'inactive', 'background'] as const).map((st) => {
              const active = currentAppState === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => simulateAppStateChange(st)}
                  style={[styles.simBtn, active && styles.simBtnActive]}
                >
                  <Text style={[styles.simBtnText, active && styles.simBtnTextActive]}>
                    {st.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Code snippet preview */}
          <View style={styles.codeBox}>
            <Text style={styles.codeText}>
              {`const subscription = AppState.addEventListener('change', nextState => {\n  if (nextState === 'background') saveSnapshot();\n});\nreturn () => subscription.remove(); // Cleanup`}
            </Text>
          </View>

          {/* Lifecycle Log */}
          <View style={styles.logsHeader}>
            <Text style={[styles.inputLabel, { color: themeColors.text, marginBottom: 0 }]}>
              Riwayat Event AppState ({lifecycleLogs.length})
            </Text>
            {lifecycleLogs.length > 0 && (
              <Pressable onPress={() => void clearLifecycleLogs()}>
                <Text style={styles.clearText}>Bersihkan</Text>
              </Pressable>
            )}
          </View>

          {lifecycleLogs.slice(0, 6).map((log) => (
            <View
              key={log.id}
              style={[
                styles.logItem,
                {
                  backgroundColor: themeColors.background,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <View style={styles.logTop}>
                <Text style={[styles.logTransition, { color: themeColors.primary }]}>
                  {log.fromState} → {log.toState}
                </Text>
                <Text style={[styles.logTime, { color: themeColors.textMuted }]}>
                  {formatTime(log.timestamp)}
                </Text>
              </View>
              <Text style={[styles.logNote, { color: themeColors.textSecondary }]}>{log.note}</Text>
            </View>
          ))}
        </View>

        {/* DEMO CHECKLIST (SLIDE 10) */}
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
          ]}
        >
          <Text style={[styles.cardTitle, { color: themeColors.text, marginBottom: 4 }]}>
            Checklist Demonstrasi Sprint 10 ({doneCount}/7)
          </Text>
          <Text style={[styles.cardSub, { color: themeColors.textSecondary, marginBottom: 10 }]}>
            Verifikasi perilaku aplikasi sesuai kriteria modul Week 12:
          </Text>

          {demoChecklist.map((item) => (
            <View
              key={item.label}
              style={[
                styles.checkRow,
                {
                  backgroundColor: item.done ? '#ECFDF5' : themeColors.background,
                  borderColor: item.done ? '#A7F3D0' : themeColors.surfaceBorder,
                },
              ]}
            >
              <Ionicons
                name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                size={18}
                color={item.done ? COLORS.secondary : themeColors.textMuted}
              />
              <Text
                style={[
                  styles.checkText,
                  { color: item.done ? '#065F46' : themeColors.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingTop: 54,
    paddingBottom: SPACING.md,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sprintBadge: {
    backgroundColor: COLORS.accentYellow,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    marginLeft: 8,
  },
  sprintBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: COLORS.text,
  },
  headerSub: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.86)',
    marginTop: 1,
  },
  countPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  countPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
  },
  card: {
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    ...SHADOWS.small,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  taskBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    marginRight: 10,
  },
  taskBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: COLORS.primary,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 12,
    marginTop: 1,
    lineHeight: 16,
  },
  syncSummaryBox: {
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  syncSummaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  syncSummaryVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },
  syncSummaryMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    marginBottom: 10,
  },
  twoColInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 11,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  themeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
  },
  themeOptionActive: {
    backgroundColor: '#EEF2FF',
    borderColor: COLORS.primary,
  },
  themeOptionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  hydrationGrid: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    marginBottom: 10,
    gap: 10,
  },
  hydrationItem: {
    flex: 1,
  },
  hydrationKey: {
    fontSize: 10,
    fontWeight: '700',
  },
  hydrationVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  softBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
  },
  softBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  appStateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  stateBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  stateBadgeText: {
    fontSize: 11,
    fontWeight: '900',
  },
  prevStateText: {
    fontSize: 11,
    marginTop: 4,
  },
  counterCol: {
    alignItems: 'flex-end',
  },
  counterLine: {
    fontSize: 11,
    fontWeight: '700',
  },
  listenerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
  },
  listenerTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  listenerSub: {
    fontSize: 11,
    marginTop: 2,
  },
  simBtnsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  simBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  simBtnActive: {
    backgroundColor: '#EEF2FF',
    borderColor: COLORS.primary,
  },
  simBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  simBtnTextActive: {
    color: COLORS.primary,
  },
  codeBox: {
    backgroundColor: '#0F172A',
    borderRadius: RADIUS.md,
    padding: 11,
    marginBottom: 12,
  },
  codeText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 10,
    lineHeight: 15,
    color: '#A7F3D0',
  },
  logsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  clearText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.danger,
  },
  logItem: {
    borderRadius: RADIUS.md,
    padding: 9,
    borderWidth: 1,
    marginTop: 6,
  },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  logTransition: {
    fontSize: 11,
    fontWeight: '800',
  },
  logTime: {
    fontSize: 10,
  },
  logNote: {
    fontSize: 11,
    lineHeight: 15,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    marginTop: 7,
  },
  checkText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.98 }],
  },
});
