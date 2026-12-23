import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { APP_CONFIG, runAutomatedConfigAudit } from '../config/env';
import {
  ApiFailureError,
  classifyAppError,
  HandledAppError,
  InvalidResponseError,
  NetworkTimeoutError,
  UnexpectedStateError,
} from '../utils/errorHandler';
import { AppLogger, SafeLogEntry } from '../utils/logger';
import { useResponsiveLayout } from '../utils/responsive';
import { ErrorBoundary } from '../components/ErrorBoundary';

type SectionTab = 'ui-error' | 'env-sec' | 'build-id' | 'qa-done';

const STORAGE_KEYS_S12 = {
  SECURITY: '@ruangkos_s12_security_v1',
  QA: '@ruangkos_s12_qa_v1',
  DONE: '@ruangkos_s12_done_v1',
};

const SECURITY_CHECKLIST_ITEMS = [
  'Tidak ada API secret atau private key di source code.',
  'Debug mode dinonaktifkan pada build production.',
  'Permission (Lokasi, Notifikasi, Sensor) hanya sesuai fitur.',
  'Log tidak menampilkan JWT token atau data sensitif penghuni.',
  'Endpoint API production dan REST menggunakan HTTPS.',
  'Konfigurasi env dan hak akses ditinjau sebelum build.',
];

const QA_CHECKLIST_ITEMS = [
  'Seluruh fitur utama RuangKos (Piket, Jadwal, Penghuni) berjalan.',
  'Navigasi antarhalaman & tab berjalan benar tanpa stuck.',
  'REST API todo piket & konektivitas internet teruji.',
  'Permission perangkat (Lokasi & Notifikasi) berfungsi sesuai kebutuhan.',
  'Push & local notification pengingat piket diuji.',
  'Lokasi peta kos & sensor akselerometer diuji pada perangkat.',
  'Kompatibilitas Android/iOS serta orientasi & ukuran layar diuji.',
  'Tidak ada error kritis maupun crash pada alur utama.',
];

const DONE_CHECKLIST_ITEMS = [
  'UI final RuangKos konsisten, adaptif, dan aman terhadap safe area.',
  'Error handling (timeout, API, invalid, unexpected) teruji.',
  'Production config & security review telah diselesaikan.',
  'Application ID (com.ruangkos.app) & versioning (1.0.0) benar.',
  'Final QA validation selesai dilaksanakan.',
  'Konfigurasi EAS production build (eas.json) siap dipakai.',
  'Hasil build (APK/AAB atau IPA) siap diinstal & dijalankan.',
  'Demo release candidate & bukti pengujian tersedia.',
];

interface DemoAgendaItem {
  num: string;
  title: string;
  desc: string;
  color: string;
  actionLabel: string;
  targetTab?: SectionTab;
  targetRoute?: string;
}

const DEMO_AGENDA_ITEMS: DemoAgendaItem[] = [
  {
    num: '01',
    title: 'Run production app',
    desc: 'Jalankan RuangKos dari hasil production/preview build.',
    color: '#087CC5',
    actionLabel: 'Buka Beranda',
    targetRoute: '/(tabs)',
  },
  {
    num: '02',
    title: 'Show navigation & UI',
    desc: 'Tunjukkan navigasi tabs, Light/Dark mode, & layout adaptif.',
    color: '#7C3AED',
    actionLabel: 'Preview UI',
    targetTab: 'ui-error',
  },
  {
    num: '03',
    title: 'Demonstrate error handling',
    desc: 'Simulasikan satu skenario error & jalur recovery ErrorBoundary.',
    color: '#D97706',
    actionLabel: 'Lab Error',
    targetTab: 'ui-error',
  },
  {
    num: '04',
    title: 'Show validation result',
    desc: 'Tampilkan bukti QA, 5 Security Test, sensor jadwal & peta.',
    color: '#059669',
    actionLabel: 'Tab Sensor',
    targetRoute: '/(tabs)/sensor',
  },
  {
    num: '05',
    title: 'Show release configuration',
    desc: 'Jelaskan env separation, permission app.json, & masked logging.',
    color: '#087CC5',
    actionLabel: 'Env & Security',
    targetTab: 'env-sec',
  },
  {
    num: '06',
    title: 'Present build artifact',
    desc: 'Tunjukkan konfigurasi APK/AAB/IPA (eas.json) & jalankan hasil build.',
    color: '#7C3AED',
    actionLabel: 'Build & ID',
    targetTab: 'build-id',
  },
];

const CrashProbe: React.FC = () => (
  <View style={probeStyles.healthyBox}>
    <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
    <Text style={probeStyles.healthyText}>
      Komponen Kartu Piket berjalan normal & terlindungi ErrorBoundary.
    </Text>
  </View>
);

const probeStyles = StyleSheet.create({
  healthyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  healthyText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#065F46',
  },
});

export default function ReleaseReadinessScreen() {
  const router = useRouter();
  const { themeColors, themeMode } = useApp();
  const isDark = themeMode === 'dark';
  const insets = useSafeAreaInsets();
  const responsive = useResponsiveLayout();

  const [activeTab, setActiveTab] = useState<SectionTab>('ui-error');
  const [previewDevice, setPreviewDevice] = useState<'phone' | 'tablet'>('phone');
  const [simulatedError, setSimulatedError] = useState<HandledAppError | null>(null);
  const [triggerBoundaryCrash, setTriggerBoundaryCrash] = useState(false);
  const [boundaryKey, setBoundaryKey] = useState(0);

  const [selectedEnvView, setSelectedEnvView] = useState<'development' | 'production'>('production');
  const [selectedPlatform, setSelectedPlatform] = useState<'android' | 'ios'>('android');
  const [recentLogs, setRecentLogs] = useState<SafeLogEntry[]>(() => AppLogger.getRecentLogs());

  const [metaName, setMetaName] = useState<string>(APP_CONFIG.identity.name);
  const [metaId, setMetaId] = useState<string>(APP_CONFIG.identity.androidPackage);
  const [metaVersion, setMetaVersion] = useState<string>(APP_CONFIG.identity.version);
  const [metaBuild, setMetaBuild] = useState<string>(String(APP_CONFIG.identity.androidVersionCode));

  const [securityChecks, setSecurityChecks] = useState<boolean[]>(
    Array(SECURITY_CHECKLIST_ITEMS.length).fill(false)
  );
  const [qaChecks, setQaChecks] = useState<boolean[]>(
    Array(QA_CHECKLIST_ITEMS.length).fill(false)
  );
  const [doneChecks, setDoneChecks] = useState<boolean[]>(
    Array(DONE_CHECKLIST_ITEMS.length).fill(false)
  );

  const audit = useMemo(() => runAutomatedConfigAudit(), []);

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS_S12.SECURITY),
      AsyncStorage.getItem(STORAGE_KEYS_S12.QA),
      AsyncStorage.getItem(STORAGE_KEYS_S12.DONE),
    ])
      .then(([secRaw, qaRaw, doneRaw]) => {
        if (!active) return;
        if (secRaw) {
          const parsed = JSON.parse(secRaw);
          if (Array.isArray(parsed) && parsed.length === SECURITY_CHECKLIST_ITEMS.length) {
            setSecurityChecks(parsed.map(Boolean));
          }
        }
        if (qaRaw) {
          const parsed = JSON.parse(qaRaw);
          if (Array.isArray(parsed) && parsed.length === QA_CHECKLIST_ITEMS.length) {
            setQaChecks(parsed.map(Boolean));
          }
        }
        if (doneRaw) {
          const parsed = JSON.parse(doneRaw);
          if (Array.isArray(parsed) && parsed.length === DONE_CHECKLIST_ITEMS.length) {
            setDoneChecks(parsed.map(Boolean));
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const toggleCheckItem = useCallback(
    (
      index: number,
      list: boolean[],
      setter: React.Dispatch<React.SetStateAction<boolean[]>>,
      storageKey: string
    ) => {
      const next = list.map((val, idx) => (idx === index ? !val : val));
      setter(next);
      AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {});
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
    },
    []
  );

  const handleSimulateError = useCallback(
    (type: 'timeout' | 'api' | 'invalid' | 'state') => {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}

      let rawError: Error;
      if (type === 'timeout') {
        rawError = new NetworkTimeoutError('Batas waktu memuat jadwal piket kos habis.');
      } else if (type === 'api') {
        rawError = new ApiFailureError(503, 'Layanan API RuangKos sedang perawatan.');
      } else if (type === 'invalid') {
        rawError = new InvalidResponseError('Payload daftar tugas kos tidak berbentuk array.');
      } else {
        rawError = new UnexpectedStateError('Indeks kamar kos tidak valid.');
      }

      const handled = classifyAppError(rawError, 'ReleaseErrorLab', { silentConsole: true });
      setSimulatedError(handled);
      setRecentLogs(AppLogger.getRecentLogs());
    },
    []
  );

  const handleTestMaskedLog = useCallback(() => {
    AppLogger.info(
      'SecurityAudit',
      'Mengirim Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature123 dan ExponentPushToken[RuangKosDemo99]'
    );
    setRecentLogs(AppLogger.getRecentLogs());
  }, []);

  const simulatedBoundaryError = useMemo(
    () =>
      triggerBoundaryCrash
        ? new UnexpectedStateError('Simulasi state komponen tidak terduga pada kartu piket kos.')
        : null,
    [triggerBoundaryCrash]
  );

  const handleSimulateBoundaryCrash = useCallback(() => {
    classifyAppError(
      new UnexpectedStateError('Simulasi state komponen tidak terduga pada kartu piket kos.'),
      'ErrorBoundarySandbox',
      { silentConsole: true }
    );
    setRecentLogs(AppLogger.getRecentLogs());
    setTriggerBoundaryCrash(true);
  }, []);
  const securityPassedCount = useMemo(() => securityChecks.filter(Boolean).length, [securityChecks]);
  const qaPassedCount = useMemo(() => qaChecks.filter(Boolean).length, [qaChecks]);
  const donePassedCount = useMemo(() => doneChecks.filter(Boolean).length, [doneChecks]);

  const totalAutoPassed = useMemo(
    () =>
      [
        audit.usesHttpsApi,
        audit.usesHttpsTodos,
        audit.hasValidAppIdentity,
        audit.noPublicSecretKeys,
        audit.debugDisabledInProd,
      ].filter(Boolean).length,
    [audit]
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: themeColors.background }]}
      edges={['top', 'left', 'right']}
    >
      {/* Top Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: themeColors.surface,
            borderBottomColor: themeColors.surfaceBorder,
            paddingHorizontal: responsive.horizontalPadding,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="arrow-back" size={20} color={themeColors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: themeColors.text }]}>
            Kesiapan Rilis & Build
          </Text>
          <Text style={[styles.headerSub, { color: themeColors.textSecondary }]}>
            Sprint 12 • Production Readiness ({APP_CONFIG.identity.name} v{APP_CONFIG.identity.version})
          </Text>
        </View>
        <View style={styles.releaseBadge}>
          <Text style={styles.releaseBadgeText}>v{APP_CONFIG.identity.version}</Text>
        </View>
      </View>

      {/* Section Switcher Tabs */}
      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: themeColors.surface,
            borderBottomColor: themeColors.surfaceBorder,
            paddingHorizontal: responsive.horizontalPadding,
          },
        ]}
      >
        {(
          [
            { id: 'ui-error', label: 'UI & Error', icon: 'shield-checkmark-outline' },
            { id: 'env-sec', label: 'Env & Security', icon: 'lock-closed-outline' },
            { id: 'build-id', label: 'Build & ID', icon: 'cube-outline' },
            { id: 'qa-done', label: 'QA & Sprint 12', icon: 'rocket-outline' },
          ] as { id: SectionTab; label: string; icon: keyof typeof Ionicons.glyphMap }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[
                styles.tabBtn,
                active && {
                  backgroundColor: isDark ? '#1E3A5F' : '#EBF5FF',
                  borderColor: COLORS.primary,
                },
              ]}
            >
              <Ionicons
                name={tab.icon}
                size={14}
                color={active ? COLORS.primary : themeColors.textSecondary}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: active ? COLORS.primary : themeColors.textSecondary },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: responsive.horizontalPadding,
            paddingBottom: Math.max(32, insets.bottom + 20),
            maxWidth: responsive.contentMaxWidth,
            alignSelf: 'center',
            width: '100%',
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Status Summary Banner */}
        <View
          style={[
            styles.summaryBanner,
            { backgroundColor: isDark ? '#13264E' : '#142653' },
          ]}
        >
          <View style={styles.summaryTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryEyebrow}>RUANGKOS · RELEASE CANDIDATE</Text>
              <Text style={styles.summaryTitle}>Production Readiness Center</Text>
            </View>
            <View style={styles.envPill}>
              <Text style={styles.envPillText}>{APP_CONFIG.appEnv.toUpperCase()}</Text>
            </View>
          </View>
          <View style={styles.summaryMetrics}>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatLabel}>AUTO AUDIT</Text>
              <Text style={[styles.summaryStatValue, { color: '#7EE1B2' }]}>
                {totalAutoPassed}/5
              </Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatLabel}>SECURITY</Text>
              <Text style={[styles.summaryStatValue, { color: '#FFDB73' }]}>
                {securityPassedCount}/{SECURITY_CHECKLIST_ITEMS.length}
              </Text>
            </View>
            <View style={styles.summaryStat}>
              <Text style={styles.summaryStatLabel}>QA & DOD</Text>
              <Text style={[styles.summaryStatValue, { color: '#7DC9FF' }]}>
                {qaPassedCount + donePassedCount}/16
              </Text>
            </View>
          </View>
        </View>

        {/* TAB 1: UI & ERROR LAB */}
        {activeTab === 'ui-error' && (
          <View style={styles.sectionGap}>
            {/* Responsive & Safe Area Card */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.primary }]}>
                RESPONSIVE UI & SAFE AREA
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Adaptasi Layar Perangkat Aktif
              </Text>
              <Text style={[styles.cardDesc, { color: themeColors.textSecondary }]}>
                Mengukur dimensi layar, breakpoint, orientasi, serta batas safe area agar UI RuangKos tidak terpotong notch maupun gesture bar.
              </Text>

              <View style={styles.infoGrid}>
                <View style={[styles.infoCell, { backgroundColor: themeColors.surfaceMuted }]}>
                  <Text style={[styles.infoLabel, { color: themeColors.textMuted }]}>DIMENSI</Text>
                  <Text style={[styles.infoVal, { color: themeColors.text }]}>
                    {Math.round(responsive.width)} × {Math.round(responsive.height)}
                  </Text>
                </View>
                <View style={[styles.infoCell, { backgroundColor: themeColors.surfaceMuted }]}>
                  <Text style={[styles.infoLabel, { color: themeColors.textMuted }]}>BREAKPOINT</Text>
                  <Text style={[styles.infoVal, { color: themeColors.text }]}>
                    {responsive.breakpoint.toUpperCase()} ({responsive.gridColumns} col)
                  </Text>
                </View>
                <View style={[styles.infoCell, { backgroundColor: themeColors.surfaceMuted }]}>
                  <Text style={[styles.infoLabel, { color: themeColors.textMuted }]}>ORIENTASI</Text>
                  <Text style={[styles.infoVal, { color: themeColors.text }]}>
                    {responsive.isLandscape ? 'Landscape' : 'Portrait'}
                  </Text>
                </View>
                <View style={[styles.infoCell, { backgroundColor: themeColors.surfaceMuted }]}>
                  <Text style={[styles.infoLabel, { color: themeColors.textMuted }]}>SAFE AREA</Text>
                  <Text style={[styles.infoVal, { color: themeColors.text }]}>
                    T:{Math.round(insets.top)} B:{Math.round(insets.bottom)}
                  </Text>
                </View>
              </View>

              {/* Interactive Phone vs Tablet Preview */}
              <View style={styles.segmentRow}>
                {(['phone', 'tablet'] as const).map((mode) => (
                  <Pressable
                    key={mode}
                    onPress={() => setPreviewDevice(mode)}
                    style={[
                      styles.segmentBtn,
                      { borderColor: themeColors.surfaceBorder },
                      previewDevice === mode && styles.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color:
                            previewDevice === mode ? '#FFFFFF' : themeColors.textSecondary,
                        },
                      ]}
                    >
                      {mode === 'phone' ? 'Smartphone (1 Kolom)' : 'Tablet (2 Kolom)'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View
                style={[
                  styles.previewShell,
                  {
                    backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
                    borderColor: themeColors.surfaceBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.previewFrame,
                    previewDevice === 'tablet' && styles.previewFrameTablet,
                    { backgroundColor: themeColors.surface, borderColor: '#1E293B' },
                  ]}
                >
                  <View style={styles.previewAppBar}>
                    <Text style={styles.previewAppBarText}>RUANGKOS · JADWAL PIKET</Text>
                  </View>
                  <View
                    style={[
                      styles.previewTiles,
                      previewDevice === 'tablet' && styles.previewTilesTablet,
                    ]}
                  >
                    {['Sapu Kamar', 'Cuci Piring', 'Buang Sampah', 'Pel Lorong'].map((task) => (
                      <View
                        key={task}
                        style={[
                          styles.previewTile,
                          previewDevice === 'tablet' && { width: '48%' },
                          { backgroundColor: isDark ? '#1E293B' : '#EBF5FF' },
                        ]}
                      >
                        <Text
                          style={[styles.previewTileText, { color: themeColors.text }]}
                          numberOfLines={1}
                        >
                          {task}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </View>

            {/* Error Handling Simulator Card */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.danger }]}>
                ERROR HANDLING & RECOVERY
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Simulator 4 Skenario Error RuangKos
              </Text>
              <Text style={[styles.cardDesc, { color: themeColors.textSecondary }]}>
                Alur penanganan defensif: Detect → Classify → Inform User (tanpa stack trace mentah) → Recover.
              </Text>

              <View style={styles.buttonGrid}>
                <Pressable
                  onPress={() => handleSimulateError('timeout')}
                  style={[styles.simBtn, { borderColor: themeColors.surfaceBorder }]}
                >
                  <Text style={[styles.simBtnTitle, { color: themeColors.text }]}>
                    Network Timeout
                  </Text>
                  <Text style={[styles.simBtnSub, { color: themeColors.textMuted }]}>
                    RK-NET-TIMEOUT
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSimulateError('api')}
                  style={[styles.simBtn, { borderColor: themeColors.surfaceBorder }]}
                >
                  <Text style={[styles.simBtnTitle, { color: themeColors.text }]}>
                    API Failure (503)
                  </Text>
                  <Text style={[styles.simBtnSub, { color: themeColors.textMuted }]}>
                    RK-API-503
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSimulateError('invalid')}
                  style={[styles.simBtn, { borderColor: themeColors.surfaceBorder }]}
                >
                  <Text style={[styles.simBtnTitle, { color: themeColors.text }]}>
                    Invalid Response
                  </Text>
                  <Text style={[styles.simBtnSub, { color: themeColors.textMuted }]}>
                    RK-DATA-INVALID
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleSimulateError('state')}
                  style={[styles.simBtn, { borderColor: themeColors.surfaceBorder }]}
                >
                  <Text style={[styles.simBtnTitle, { color: themeColors.text }]}>
                    Unexpected State
                  </Text>
                  <Text style={[styles.simBtnSub, { color: themeColors.textMuted }]}>
                    RK-APP-STATE
                  </Text>
                </Pressable>
              </View>

              {simulatedError && (
                <View style={styles.errorBanner}>
                  <View style={styles.errorBannerHeader}>
                    <Ionicons name="warning" size={18} color={COLORS.danger} />
                    <Text style={styles.errorBannerCode}>{simulatedError.code}</Text>
                  </View>
                  <Text style={styles.errorBannerTitle}>{simulatedError.userTitle}</Text>
                  <Text style={styles.errorBannerMsg}>{simulatedError.userMessage}</Text>
                  <Pressable
                    onPress={() => setSimulatedError(null)}
                    style={styles.recoverBtn}
                  >
                    <Ionicons name="refresh" size={14} color="#FFFFFF" />
                    <Text style={styles.recoverBtnText}>{simulatedError.recoveryLabel}</Text>
                  </Pressable>
                </View>
              )}

              {/* Live ErrorBoundary Sandbox */}
              <Text style={[styles.subHeading, { color: themeColors.text }]}>
                Uji Root ErrorBoundary Sandbox
              </Text>
              <ErrorBoundary
                key={boundaryKey}
                fallbackTitle="Kartu Piket Dipulihkan Aman"
                simulatedError={simulatedBoundaryError}
                onReset={() => {
                  setTriggerBoundaryCrash(false);
                  setBoundaryKey((k) => k + 1);
                }}
              >
                <CrashProbe />
              </ErrorBoundary>
              {!triggerBoundaryCrash && (
                <Pressable
                  onPress={handleSimulateBoundaryCrash}
                  style={[styles.dangerOutlineBtn, { borderColor: COLORS.danger }]}
                >
                  <Ionicons name="bug-outline" size={16} color={COLORS.danger} />
                  <Text style={[styles.dangerOutlineText, { color: COLORS.danger }]}>
                    Simulasikan Crash Komponen (Uji ErrorBoundary)
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* TAB 2: ENV & SECURITY */}
        {activeTab === 'env-sec' && (
          <View style={styles.sectionGap}>
            {/* Environment Config Separation */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.primary }]}>
                PRODUCTION CONFIGURATION
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Pemisahan Environment (Dev vs Production)
              </Text>
              <Text style={[styles.cardDesc, { color: themeColors.textSecondary }]}>
                Menggunakan config/env.ts agar endpoint API, logging, dan debug mode tidak tercampur saat build rilis.
              </Text>

              <View style={styles.segmentRow}>
                {(['development', 'production'] as const).map((env) => (
                  <Pressable
                    key={env}
                    onPress={() => setSelectedEnvView(env)}
                    style={[
                      styles.segmentBtn,
                      { borderColor: themeColors.surfaceBorder },
                      selectedEnvView === env && styles.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color:
                            selectedEnvView === env ? '#FFFFFF' : themeColors.textSecondary,
                        },
                      ]}
                    >
                      {env === 'development' ? 'Development' : 'Production'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.codeBlock}>
                <Text style={styles.codeText}>
                  {selectedEnvView === 'development'
                    ? `// Development (.env.local)\nEXPO_PUBLIC_APP_ENV=development\nEXPO_PUBLIC_API_URL=https://dev-api.ruangkos.id/api/v1\nEXPO_PUBLIC_TODOS_API_URL=https://jsonplaceholder.typicode.com/todos\nEXPO_PUBLIC_DEBUG_MODE=true`
                    : `// Production (eas.json -> build.production.env)\nEXPO_PUBLIC_APP_ENV=production\nEXPO_PUBLIC_API_URL=https://api.ruangkos.id/api/v1\nEXPO_PUBLIC_TODOS_API_URL=https://jsonplaceholder.typicode.com/todos\nEXPO_PUBLIC_DEBUG_MODE=false`}
                </Text>
              </View>

              <View style={[styles.warningNote, { backgroundColor: isDark ? '#3F2D0B' : '#FFFBEB' }]}>
                <Ionicons name="alert-circle" size={16} color="#D97706" />
                <Text style={[styles.warningNoteText, { color: isDark ? '#FDE68A' : '#92400E' }]}>
                  Variabel EXPO_PUBLIC_* ikut dibundel ke aplikasi klien. Jangan menyimpan API secret atau private key di dalamnya.
                </Text>
              </View>
            </View>

            {/* Automated Config Audit & Masked Logging */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.success }]}>
                SECURITY RELEASE AUDIT
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Pemeriksaan Otomatis & Log Terkendali
              </Text>

              <View style={styles.auditList}>
                {[
                  { label: 'API Utama RuangKos memakai HTTPS', ok: audit.usesHttpsApi },
                  { label: 'Endpoint REST Todo memakai HTTPS', ok: audit.usesHttpsTodos },
                  { label: 'Identitas App & Bundle ID valid', ok: audit.hasValidAppIdentity },
                  { label: 'Tidak ada nama variabel secret di EXPO_PUBLIC_*', ok: audit.noPublicSecretKeys },
                  { label: 'Debug mode nonaktif jika APP_ENV=production', ok: audit.debugDisabledInProd },
                ].map((row) => (
                  <View
                    key={row.label}
                    style={[styles.auditRow, { borderColor: themeColors.surfaceBorder }]}
                  >
                    <Ionicons
                      name={row.ok ? 'checkmark-circle' : 'close-circle'}
                      size={18}
                      color={row.ok ? COLORS.success : COLORS.danger}
                    />
                    <Text style={[styles.auditText, { color: themeColors.text }]}>
                      {row.label}
                    </Text>
                  </View>
                ))}
              </View>

              <Pressable onPress={handleTestMaskedLog} style={styles.primaryBtn}>
                <Ionicons name="eye-off-outline" size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  Uji Masking Token pada Log Produksi
                </Text>
              </Pressable>

              {recentLogs.slice(0, 3).map((log) => (
                <View
                  key={log.id}
                  style={[styles.logBox, { backgroundColor: themeColors.surfaceMuted }]}
                >
                  <Text style={[styles.logMeta, { color: themeColors.textMuted }]}>
                    [{log.timestamp}] {log.level.toUpperCase()} · {log.scope}
                  </Text>
                  <Text style={[styles.logMsg, { color: themeColors.text }]}>
                    {log.message}
                  </Text>
                </View>
              ))}

              {/* Security Checklist */}
              <Text style={[styles.subHeading, { color: themeColors.text }]}>
                Checklist Keamanan Rilis ({securityPassedCount}/{SECURITY_CHECKLIST_ITEMS.length})
              </Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${(securityPassedCount / SECURITY_CHECKLIST_ITEMS.length) * 100}%`,
                    },
                  ]}
                />
              </View>
              {SECURITY_CHECKLIST_ITEMS.map((item, idx) => (
                <Pressable
                  key={item}
                  onPress={() =>
                    toggleCheckItem(
                      idx,
                      securityChecks,
                      setSecurityChecks,
                      STORAGE_KEYS_S12.SECURITY
                    )
                  }
                  style={[styles.checkRow, { borderColor: themeColors.surfaceBorder }]}
                >
                  <Ionicons
                    name={securityChecks[idx] ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={securityChecks[idx] ? COLORS.primary : themeColors.textMuted}
                  />
                  <Text style={[styles.checkText, { color: themeColors.text }]}>{item}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* TAB 3: BUILD & IDENTITY */}
        {activeTab === 'build-id' && (
          <View style={styles.sectionGap}>
            {/* App Identity & Versioning */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.primary }]}>
                APP IDENTITY & VERSIONING
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Metadata Rilis RuangKos
              </Text>
              <Text style={[styles.cardDesc, { color: themeColors.textSecondary }]}>
                Dikonfigurasi konsisten di app.json agar aplikasi dikenali unik saat dipasang dan diperbarui di Android/iOS.
              </Text>

              <View style={styles.metaPreview}>
                <View style={styles.metaAppIcon}>
                  <Ionicons name="sparkles" size={26} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metaAppTitle}>{metaName || 'RuangKos'}</Text>
                  <Text style={styles.metaAppSub}>
                    {metaId || 'com.ruangkos.app'}
                    {'\n'}Version {metaVersion || '1.0.0'} · Build {metaBuild || '1'}
                  </Text>
                </View>
              </View>

              <View style={styles.inputGrid}>
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: themeColors.textMuted }]}>
                    APP NAME
                  </Text>
                  <TextInput
                    value={metaName}
                    onChangeText={setMetaName}
                    style={[
                      styles.inputBox,
                      {
                        color: themeColors.text,
                        backgroundColor: themeColors.surfaceMuted,
                        borderColor: themeColors.surfaceBorder,
                      },
                    ]}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: themeColors.textMuted }]}>
                    APPLICATION / BUNDLE ID
                  </Text>
                  <TextInput
                    value={metaId}
                    onChangeText={setMetaId}
                    autoCapitalize="none"
                    style={[
                      styles.inputBox,
                      {
                        color: themeColors.text,
                        backgroundColor: themeColors.surfaceMuted,
                        borderColor: themeColors.surfaceBorder,
                      },
                    ]}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: themeColors.textMuted }]}>
                    VERSION
                  </Text>
                  <TextInput
                    value={metaVersion}
                    onChangeText={setMetaVersion}
                    style={[
                      styles.inputBox,
                      {
                        color: themeColors.text,
                        backgroundColor: themeColors.surfaceMuted,
                        borderColor: themeColors.surfaceBorder,
                      },
                    ]}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: themeColors.textMuted }]}>
                    BUILD / VERSION CODE
                  </Text>
                  <TextInput
                    value={metaBuild}
                    onChangeText={setMetaBuild}
                    keyboardType="numeric"
                    style={[
                      styles.inputBox,
                      {
                        color: themeColors.text,
                        backgroundColor: themeColors.surfaceMuted,
                        borderColor: themeColors.surfaceBorder,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>

            {/* EAS Production Build */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.secondary }]}>
                EXPO EAS · PRODUCTION BUILD
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Konfigurasi Package Aplikasi (eas.json)
              </Text>
              <Text style={[styles.cardDesc, { color: themeColors.textSecondary }]}>
                Pilih target platform untuk melihat profil build dan perintah EAS CLI yang tersedia pada project RuangKos.
              </Text>

              <View style={styles.segmentRow}>
                {(['android', 'ios'] as const).map((plat) => (
                  <Pressable
                    key={plat}
                    onPress={() => setSelectedPlatform(plat)}
                    style={[
                      styles.segmentBtn,
                      { borderColor: themeColors.surfaceBorder },
                      selectedPlatform === plat && styles.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color:
                            selectedPlatform === plat ? '#FFFFFF' : themeColors.textSecondary,
                        },
                      ]}
                    >
                      {plat === 'android' ? 'Android (APK / AAB)' : 'iOS (IPA)'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.codeBlock}>
                <Text style={styles.codeText}>
                  {selectedPlatform === 'android'
                    ? `# Uji internal langsung via APK (preview profile)\nnpx eas-cli build --platform android --profile preview\n\n# Rilis Google Play via AAB (production profile)\nnpx eas-cli build --platform android --profile production`
                    : `# Build iOS production IPA (memerlukan Apple Developer)\nnpx eas-cli build --platform ios --profile production`}
                </Text>
              </View>

              <View style={styles.auditList}>
                <View style={[styles.auditRow, { borderColor: themeColors.surfaceBorder }]}>
                  <Ionicons name="cube-outline" size={18} color={COLORS.primary} />
                  <Text style={[styles.auditText, { color: themeColors.text }]}>
                    {selectedPlatform === 'android'
                      ? 'APK: instalasi langsung untuk QA perangkat fisik · AAB: distribusi Google Play.'
                      : 'IPA: arsip aplikasi iOS dengan signing & provisioning profile Apple Developer.'}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* TAB 4: QA & SPRINT 12 */}
        {activeTab === 'qa-done' && (
          <View style={styles.sectionGap}>
            {/* Agenda Final Demo (01 - 06) */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.primary }]}>
                AGENDA FINAL DEMO · RUANGKOS
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                6 Langkah Presentasi Release Candidate
              </Text>
              <Text style={[styles.cardDesc, { color: themeColors.textSecondary }]}>
                Ketuk setiap langkah di bawah untuk langsung melompat ke layar atau fitur RuangKos saat presentasi berlangsung.
              </Text>

              <View style={styles.agendaGrid}>
                {DEMO_AGENDA_ITEMS.map((agenda) => (
                  <Pressable
                    key={agenda.num}
                    onPress={() => {
                      if (agenda.targetTab) {
                        setActiveTab(agenda.targetTab);
                      } else if (agenda.targetRoute) {
                        router.push(agenda.targetRoute as any);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.agendaCard,
                      {
                        backgroundColor: themeColors.surfaceMuted,
                        borderColor: themeColors.surfaceBorder,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.agendaHeader}>
                      <View
                        style={[
                          styles.agendaBadge,
                          { backgroundColor: `${agenda.color}20` },
                        ]}
                      >
                        <Text style={[styles.agendaNum, { color: agenda.color }]}>
                          {agenda.num}
                        </Text>
                      </View>
                      <Text style={[styles.agendaAction, { color: agenda.color }]}>
                        {agenda.actionLabel} →
                      </Text>
                    </View>
                    <Text style={[styles.agendaTitle, { color: themeColors.text }]}>
                      {agenda.title}
                    </Text>
                    <Text style={[styles.agendaDesc, { color: themeColors.textSecondary }]}>
                      {agenda.desc}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Final QA Validation */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.primary }]}>
                FINAL APPLICATION VALIDATION · QA
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Checklist QA Sebelum Distribusi ({qaPassedCount}/{QA_CHECKLIST_ITEMS.length})
              </Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${(qaPassedCount / QA_CHECKLIST_ITEMS.length) * 100}%` },
                  ]}
                />
              </View>
              {QA_CHECKLIST_ITEMS.map((item, idx) => (
                <Pressable
                  key={item}
                  onPress={() =>
                    toggleCheckItem(idx, qaChecks, setQaChecks, STORAGE_KEYS_S12.QA)
                  }
                  style={[styles.checkRow, { borderColor: themeColors.surfaceBorder }]}
                >
                  <Ionicons
                    name={qaChecks[idx] ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={qaChecks[idx] ? COLORS.primary : themeColors.textMuted}
                  />
                  <Text style={[styles.checkText, { color: themeColors.text }]}>{item}</Text>
                </Pressable>
              ))}
            </View>

            {/* Sprint 12 Definition of Done */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={[styles.cardKicker, { color: COLORS.success }]}>
                SPRINT 12 · DEFINITION OF DONE
              </Text>
              <Text style={[styles.cardTitle, { color: themeColors.text }]}>
                Kriteria Release Candidate ({donePassedCount}/{DONE_CHECKLIST_ITEMS.length})
              </Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: COLORS.success,
                      width: `${(donePassedCount / DONE_CHECKLIST_ITEMS.length) * 100}%`,
                    },
                  ]}
                />
              </View>
              {DONE_CHECKLIST_ITEMS.map((item, idx) => (
                <Pressable
                  key={item}
                  onPress={() =>
                    toggleCheckItem(idx, doneChecks, setDoneChecks, STORAGE_KEYS_S12.DONE)
                  }
                  style={[styles.checkRow, { borderColor: themeColors.surfaceBorder }]}
                >
                  <Ionicons
                    name={doneChecks[idx] ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={doneChecks[idx] ? COLORS.success : themeColors.textMuted}
                  />
                  <Text style={[styles.checkText, { color: themeColors.text }]}>{item}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 11,
    marginTop: 1,
  },
  releaseBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  releaseBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingTop: SPACING.md,
    gap: SPACING.md,
  },
  sectionGap: {
    gap: SPACING.md,
  },
  summaryBanner: {
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    ...SHADOWS.medium,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#93C5FD',
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  envPill: {
    backgroundColor: '#1E3A8A',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  envPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#DBEAFE',
  },
  summaryMetrics: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryStat: {
    flex: 1,
    backgroundColor: '#203967',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#36517E',
  },
  summaryStatLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#BFDBFE',
  },
  summaryStatValue: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 2,
  },
  card: {
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    borderWidth: 1,
    gap: 10,
    ...SHADOWS.small,
  },
  cardKicker: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cardDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  subHeading: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 4,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  infoCell: {
    width: '48%',
    borderRadius: RADIUS.md,
    padding: 10,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: '800',
  },
  infoVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  previewShell: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  previewFrame: {
    width: 190,
    borderRadius: 16,
    borderWidth: 3,
    padding: 10,
    gap: 8,
  },
  previewFrameTablet: {
    width: '100%',
    maxWidth: 320,
  },
  previewAppBar: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  previewAppBarText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  previewTiles: {
    gap: 6,
  },
  previewTilesTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  previewTile: {
    padding: 8,
    borderRadius: 8,
  },
  previewTileText: {
    fontSize: 11,
    fontWeight: '700',
  },
  buttonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  simBtn: {
    width: '48%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 10,
  },
  simBtnTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  simBtnSub: {
    fontSize: 10,
    marginTop: 2,
  },
  errorBanner: {
    backgroundColor: '#FFF0EF',
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 6,
  },
  errorBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  errorBannerCode: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.danger,
  },
  errorBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#991B1B',
  },
  errorBannerMsg: {
    fontSize: 12,
    color: '#7F1D1D',
    lineHeight: 18,
  },
  recoverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.danger,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    marginTop: 4,
  },
  recoverBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dangerOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  dangerOutlineText: {
    fontSize: 12,
    fontWeight: '700',
  },
  codeBlock: {
    backgroundColor: '#0F172A',
    borderRadius: RADIUS.md,
    padding: 12,
  },
  codeText: {
    fontSize: 11,
    lineHeight: 17,
    color: '#E2E8F0',
    fontFamily: 'monospace',
  },
  warningNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  warningNoteText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
  auditList: {
    gap: 6,
  },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  auditText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  logBox: {
    padding: 9,
    borderRadius: RADIUS.md,
    gap: 2,
  },
  logMeta: {
    fontSize: 10,
    fontWeight: '700',
  },
  logMsg: {
    fontSize: 11,
    lineHeight: 16,
  },
  progressTrack: {
    height: 8,
    borderRadius: RADIUS.full,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.full,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  checkText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  metaPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#142653',
    borderRadius: RADIUS.lg,
    padding: 14,
  },
  metaAppIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  metaAppTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  metaAppSub: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 3,
    lineHeight: 17,
  },
  inputGrid: {
    gap: 8,
  },
  inputGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '800',
  },
  inputBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
  agendaGrid: {
    gap: 8,
  },
  agendaCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 4,
  },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  agendaBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  agendaNum: {
    fontSize: 11,
    fontWeight: '900',
  },
  agendaAction: {
    fontSize: 11,
    fontWeight: '800',
  },
  agendaTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  agendaDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
});
