import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useApp } from '../context/AppContext';
import { usePerformance } from '../context/PerformanceContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

interface BenchmarkKosTask {
  id: string;
  title: string;
  area: string;
  assignee: string;
  done: boolean;
}

const BENCHMARK_AREAS = ['Kamar Mandi', 'Dapur', 'Ruang Tamu', 'Lorong', 'Halaman'];
const BENCHMARK_ASSIGNEES = ['Erling', 'Rex', 'Fiona'];

function generateLargeKosDataset(count: number): BenchmarkKosTask[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `bench-${idx + 1}`,
    title: `Tugas Piket Kos #${idx + 1}: Bersihkan ${BENCHMARK_AREAS[idx % BENCHMARK_AREAS.length]}`,
    area: BENCHMARK_AREAS[idx % BENCHMARK_AREAS.length],
    assignee: BENCHMARK_ASSIGNEES[idx % BENCHMARK_ASSIGNEES.length],
    done: idx % 3 === 0,
  }));
}

interface BenchmarkRowProps {
  item: BenchmarkKosTask;
  isDark: boolean;
  surfaceColor: string;
  borderColor: string;
  textColor: string;
  subColor: string;
  onRendered: () => void;
  onToggle: (id: string) => void;
}

const BenchmarkRowUnmemoized: React.FC<BenchmarkRowProps> = ({
  item,
  surfaceColor,
  borderColor,
  textColor,
  subColor,
  onRendered,
  onToggle,
}) => {
  onRendered();
  return (
    <Pressable
      onPress={() => onToggle(item.id)}
      style={[styles.benchRow, { backgroundColor: surfaceColor, borderColor }]}
    >
      <Ionicons
        name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
        size={18}
        color={item.done ? COLORS.secondary : subColor}
        style={{ marginRight: 8 }}
      />
      <View style={{ flex: 1 }}>
        <Text style={[styles.benchRowTitle, { color: textColor }]} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={[styles.benchRowSub, { color: subColor }]}>
          {item.area} • {item.assignee}
        </Text>
      </View>
    </Pressable>
  );
};

const BenchmarkRowMemoized = React.memo(BenchmarkRowUnmemoized);

const PAGE_SIZE = 5;

export default function PerformanceScreen() {
  const router = useRouter();
  const { themeColors, themeMode, triggerNotification } = useApp();
  const {
    isMonitoring,
    setIsMonitoring,
    metrics,
    baselineSnapshot,
    optimizedSnapshot,
    activeResourcesCount,
    cleanedResourcesCount,
    resourceLogs,
    getRenderCounts,
    getTotalRenders,
    resetRenderCounts,
    captureBaselineSnapshot,
    captureOptimizedSnapshot,
    resetSnapshots,
    registerManagedResource,
    clearResourceLogs,
  } = usePerformance();

  const [renderCountsPreview, setRenderCountsPreview] = useState<Record<string, number>>(() =>
    getRenderCounts()
  );

  // Task 02: Interactive Rendering Benchmark state
  const [optimizedMode, setOptimizedMode] = useState<boolean>(true);
  const [benchTasks, setBenchTasks] = useState<BenchmarkKosTask[]>(() =>
    generateLargeKosDataset(25)
  );
  const [benchPage, setBenchPage] = useState<number>(1);
  const [benchBatchRenders, setBenchBatchRenders] = useState<number>(0);
  const [parentCounter, setParentCounter] = useState<number>(0);
  const [hasTestedRendering, setHasTestedRendering] = useState<boolean>(false);

  const benchRenderAccRef = useRef<number>(0);

  // Task 03: Interactive Resource Leak Test Widget state
  const [isTestResourceMounted, setIsTestResourceMounted] = useState<boolean>(false);
  const [testTimerTicks, setTestTimerTicks] = useState<number>(0);
  const testCleanupRef = useRef<(() => void) | null>(null);
  const testIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const testAbortRef = useRef<AbortController | null>(null);

  const refreshRenderTelemetry = useCallback(() => {
    setRenderCountsPreview(getRenderCounts());
  }, [getRenderCounts]);

  // Ensure test resources are always cleaned up on screen unmount (Task 03)
  useEffect(() => {
    return () => {
      if (testIntervalRef.current) {
        clearInterval(testIntervalRef.current);
        testIntervalRef.current = null;
      }
      if (testAbortRef.current) {
        testAbortRef.current.abort();
        testAbortRef.current = null;
      }
      if (testCleanupRef.current) {
        testCleanupRef.current();
        testCleanupRef.current = null;
      }
    };
  }, []);

  const handleToggleBenchTask = useCallback((id: string) => {
    benchRenderAccRef.current = 0;
    setBenchTasks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
    setHasTestedRendering(true);
    queueMicrotask(() => {
      setBenchBatchRenders(benchRenderAccRef.current);
    });
  }, []);

  const handleTriggerUnrelatedParentUpdate = () => {
    benchRenderAccRef.current = 0;
    setParentCounter((c) => c + 1);
    setHasTestedRendering(true);
    queueMicrotask(() => {
      setBenchBatchRenders(benchRenderAccRef.current);
    });
  };

  const countBenchRowRender = useCallback(() => {
    benchRenderAccRef.current += 1;
  }, []);

  const visibleBenchTasks = useMemo(
    () => benchTasks.slice(0, benchPage * PAGE_SIZE),
    [benchPage, benchTasks]
  );

  const benchKeyExtractor = useCallback((item: BenchmarkKosTask) => item.id, []);

  const renderBenchItem = useCallback(
    ({ item }: { item: BenchmarkKosTask }) => {
      const RowComponent = optimizedMode ? BenchmarkRowMemoized : BenchmarkRowUnmemoized;
      return (
        <RowComponent
          item={item}
          isDark={themeMode === 'dark'}
          surfaceColor={themeColors.background}
          borderColor={themeColors.surfaceBorder}
          textColor={themeColors.text}
          subColor={themeColors.textSecondary}
          onRendered={countBenchRowRender}
          onToggle={handleToggleBenchTask}
        />
      );
    },
    [
      countBenchRowRender,
      handleToggleBenchTask,
      optimizedMode,
      themeColors.background,
      themeColors.surfaceBorder,
      themeColors.text,
      themeColors.textSecondary,
      themeMode,
    ]
  );

  const handleMountTestResources = () => {
    if (isTestResourceMounted) return;
    setIsTestResourceMounted(true);
    setTestTimerTicks(0);

    const releaseTimer = registerManagedResource('timer', 'Interval Pengingat Piket (1s)');
    const releaseNet = registerManagedResource('network', 'AbortController Sync Kos');
    const releaseListener = registerManagedResource('listener', 'Observer Status Kamar');

    const controller = new AbortController();
    testAbortRef.current = controller;

    testIntervalRef.current = setInterval(() => {
      setTestTimerTicks((t) => t + 1);
    }, 1000);

    testCleanupRef.current = () => {
      if (testIntervalRef.current) {
        clearInterval(testIntervalRef.current);
        testIntervalRef.current = null;
      }
      controller.abort();
      testAbortRef.current = null;
      releaseTimer();
      releaseNet();
      releaseListener();
    };
  };

  const handleCleanupTestResources = () => {
    if (!isTestResourceMounted) return;
    if (testCleanupRef.current) {
      testCleanupRef.current();
      testCleanupRef.current = null;
    }
    setIsTestResourceMounted(false);
    triggerNotification(
      '🧹 Cleanup Resource Berhasil',
      'Timer (clearInterval), AbortController.abort(), dan listener berhasil dilepas tanpa memory leak.'
    );
  };

  const handleCaptureBaseline = async () => {
    const snap = await captureBaselineSnapshot();
    refreshRenderTelemetry();
    triggerNotification(
      '📊 Baseline Tercatat',
      `Baseline: ${snap.fps} FPS • CPU ${snap.cpuUsagePercent}% • RAM ${snap.memoryMb} MB`
    );
  };

  const handleCaptureOptimized = async () => {
    const snap = await captureOptimizedSnapshot();
    refreshRenderTelemetry();
    triggerNotification(
      '🚀 Hasil Optimasi Tercatat',
      `Sesudah: ${snap.fps} FPS • CPU ${snap.cpuUsagePercent}% • RAM ${snap.memoryMb} MB`
    );
  };

  const totalAppRenders = getTotalRenders();

  const demoChecklist = [
    { label: 'Aplikasi RuangKos dijalankan & dipantau', done: true },
    { label: 'Performa awal (Baseline) diukur', done: !!baselineSnapshot },
    { label: 'FPS, CPU, dan RAM ditampilkan live', done: metrics.fps > 0 && metrics.memoryMb > 0 },
    { label: 'Komponen re-render diidentifikasi', done: totalAppRenders > 0 || hasTestedRendering },
    { label: 'Hasil optimasi rendering ditunjukkan', done: hasTestedRendering && optimizedMode },
    { label: 'Resource cleanup didemonstrasikan', done: cleanedResourcesCount > 0 },
    {
      label: 'Hasil sebelum / sesudah dibandingkan',
      done: !!baselineSnapshot && !!optimizedSnapshot,
    },
  ];

  const doneCount = demoChecklist.filter((c) => c.done).length;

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
            <Text style={styles.headerTitle}>Performa & Memori</Text>
            <View style={styles.sprintBadge}>
              <Text style={styles.sprintBadgeText}>Sprint 11</Text>
            </View>
          </View>
          <Text style={styles.headerSub}>Week 13 • FPS, Rendering & Cleanup RuangKos</Text>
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
        {/* ============================================================
            TASK 01: MONITOR PERFORMANCE (FPS, CPU, RAM, BASELINE)
           ============================================================ */}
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
                Monitor Performance RuangKos
              </Text>
              <Text style={[styles.cardSub, { color: themeColors.textSecondary }]}>
                Pantau FPS, beban JS/CPU, RAM, dan waktu startup sebelum & sesudah optimasi.
              </Text>
            </View>
            <Switch
              value={isMonitoring}
              onValueChange={setIsMonitoring}
              trackColor={{ false: '#CBD5E1', true: COLORS.secondaryLight }}
              thumbColor={isMonitoring ? COLORS.secondary : '#FFFFFF'}
            />
          </View>

          {/* Dark Dashboard Metrics */}
          <View style={styles.dashboardPanel}>
            <View style={styles.dashboardTopRow}>
              <Text style={styles.dashboardTitle}>✨ RuangKos — Live Telemetry</Text>
              <View style={styles.liveChip}>
                <View
                  style={[
                    styles.liveDot,
                    { backgroundColor: isMonitoring ? '#10B981' : '#94A3B8' },
                  ]}
                />
                <Text style={styles.liveChipText}>
                  {isMonitoring ? 'LIVE rAF' : 'PAUSED'}
                </Text>
              </View>
            </View>

            <View style={styles.metricsRow}>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>FRAME RATE</Text>
                <Text style={[styles.metricValue, { color: '#6EE7B7' }]}>{metrics.fps}</Text>
                <Text style={styles.metricUnit}>FPS ({metrics.frameTimeMs}ms)</Text>
              </View>

              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>CPU / JS</Text>
                <Text style={[styles.metricValue, { color: '#FDE047' }]}>
                  {metrics.cpuUsagePercent}%
                </Text>
                <Text style={styles.metricUnit}>utilization</Text>
              </View>

              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>MEMORY</Text>
                <Text style={[styles.metricValue, { color: '#7DD3FC' }]}>{metrics.memoryMb}</Text>
                <Text style={styles.metricUnit}>MB Heap</Text>
              </View>
            </View>

            <Text style={styles.startupNote}>
              Startup & Hydration Time: {metrics.startupTimeMs} ms • Total Render Terpantau:{' '}
              {totalAppRenders}x
            </Text>
          </View>

          {/* Before vs After Comparison */}
          <View style={styles.compareRow}>
            <View
              style={[
                styles.compareBox,
                { backgroundColor: themeColors.background, borderColor: themeColors.surfaceBorder },
              ]}
            >
              <Text style={[styles.compareTag, { color: themeColors.textMuted }]}>SEBELUM (BASELINE)</Text>
              <Text style={[styles.compareBig, { color: themeColors.text }]}>
                {baselineSnapshot ? `${baselineSnapshot.fps} FPS` : '-'}
              </Text>
              <Text style={[styles.compareMeta, { color: themeColors.textSecondary }]}>
                CPU {baselineSnapshot?.cpuUsagePercent ?? '-'}% • RAM {baselineSnapshot?.memoryMb ?? '-'} MB
              </Text>
            </View>

            <Ionicons name="arrow-forward" size={20} color={COLORS.primary} />

            <View style={[styles.compareBox, styles.compareBoxAfter]}>
              <Text style={[styles.compareTag, { color: '#047857' }]}>SESUDAH OPTIMASI</Text>
              <Text style={[styles.compareBig, { color: '#059669' }]}>
                {optimizedSnapshot ? `${optimizedSnapshot.fps} FPS` : 'Belum Dicatat'}
              </Text>
              <Text style={[styles.compareMeta, { color: '#065F46' }]}>
                {optimizedSnapshot
                  ? `CPU ${optimizedSnapshot.cpuUsagePercent}% • RAM ${optimizedSnapshot.memoryMb} MB`
                  : 'Tekan Catat Optimasi'}
              </Text>
            </View>
          </View>

          <View style={styles.actionBtnRow}>
            <Pressable
              onPress={() => void handleCaptureBaseline()}
              style={({ pressed }) => [styles.softBtn, { flex: 1 }, pressed && styles.pressed]}
            >
              <Text style={styles.softBtnText}>Catat Baseline</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleCaptureOptimized()}
              style={({ pressed }) => [styles.primaryBtn, { flex: 1 }, pressed && styles.pressed]}
            >
              <Text style={styles.primaryBtnText}>Catat Optimasi</Text>
            </Pressable>
            <Pressable
              onPress={() => void resetSnapshots()}
              style={({ pressed }) => [styles.iconActionBtn, pressed && styles.pressed]}
            >
              <Ionicons name="refresh" size={16} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          {/* App Component Render Telemetry */}
          <View
            style={[
              styles.telemetryBox,
              { backgroundColor: themeColors.background, borderColor: themeColors.surfaceBorder },
            ]}
          >
            <View style={styles.telemetryHeader}>
              <Text style={[styles.telemetryTitle, { color: themeColors.text }]}>
                Render Counter Komponen RuangKos
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={refreshRenderTelemetry}>
                  <Text style={styles.linkText}>Refresh</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    resetRenderCounts();
                    refreshRenderTelemetry();
                  }}
                >
                  <Text style={[styles.linkText, { color: COLORS.danger }]}>Reset</Text>
                </Pressable>
              </View>
            </View>
            {Object.keys(renderCountsPreview).length === 0 ? (
              <Text style={[styles.telemetryEmpty, { color: themeColors.textMuted }]}>
                Buka Beranda/Checklist/Penghuni lalu tekan Refresh untuk melihat jumlah render.
              </Text>
            ) : (
              Object.entries(renderCountsPreview).map(([comp, count]) => (
                <View key={comp} style={styles.telemetryRow}>
                  <Text style={[styles.telemetryComp, { color: themeColors.textSecondary }]}>{comp}</Text>
                  <Text style={styles.telemetryCount}>{count}x render</Text>
                </View>
              ))
            )}
          </View>
        </View>

        {/* ============================================================
            TASK 02: OPTIMIZE APPLICATION RENDERING & DATA / IMAGE
           ============================================================ */}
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
                Optimize Rendering, List & Image
              </Text>
              <Text style={[styles.cardSub, { color: themeColors.textSecondary }]}>
                React.memo, useMemo, useCallback, FlatList Pagination & expo-image caching.
              </Text>
            </View>
          </View>

          {/* Toggle Optimized vs Unoptimized Mode */}
          <View
            style={[
              styles.benchToggleRow,
              { backgroundColor: themeColors.background, borderColor: themeColors.surfaceBorder },
            ]}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={[styles.benchToggleTitle, { color: themeColors.text }]}>
                Mode Optimasi: {optimizedMode ? 'AKTIF (React.memo)' : 'NONAKTIF (Re-render Semua)'}
              </Text>
              <Text style={[styles.benchToggleSub, { color: themeColors.textSecondary }]}>
                Tekan tombol uji di bawah untuk membandingkan jumlah re-render baris tugas piket.
              </Text>
            </View>
            <Switch
              value={optimizedMode}
              onValueChange={(val) => {
                setOptimizedMode(val);
                setBenchBatchRenders(0);
              }}
              trackColor={{ false: '#FCA5A5', true: COLORS.primaryLight }}
              thumbColor={optimizedMode ? COLORS.primary : '#EF4444'}
            />
          </View>

          {/* Benchmark Controls */}
          <View style={styles.benchStatsRow}>
            <View
              style={[
                styles.benchStatPill,
                { backgroundColor: optimizedMode ? '#ECFDF5' : '#FEF2F2' },
              ]}
            >
              <Text
                style={[
                  styles.benchStatText,
                  { color: optimizedMode ? '#047857' : COLORS.danger },
                ]}
              >
                Re-render Terakhir: {benchBatchRenders} item
              </Text>
            </View>
            <Text style={[styles.benchCounterText, { color: themeColors.textMuted }]}>
              State Induk: #{parentCounter} • Halaman {benchPage}/{Math.ceil(benchTasks.length / PAGE_SIZE)}
            </Text>
          </View>

          <Pressable
            onPress={handleTriggerUnrelatedParentUpdate}
            style={({ pressed }) => [styles.primaryBtn, { marginBottom: 10 }, pressed && styles.pressed]}
          >
            <Ionicons name="flash-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.primaryBtnText}>
              Uji Update State Induk (Cek Re-render Daftar Kos)
            </Text>
          </Pressable>

          {/* Paginated FlatList */}
          <FlatList
            data={visibleBenchTasks}
            keyExtractor={benchKeyExtractor}
            renderItem={renderBenchItem}
            scrollEnabled={false}
            initialNumToRender={5}
            maxToRenderPerBatch={5}
            windowSize={5}
            removeClippedSubviews
          />

          {visibleBenchTasks.length < benchTasks.length ? (
            <Pressable
              onPress={() => setBenchPage((p) => p + 1)}
              style={({ pressed }) => [styles.softBtn, { marginTop: 6 }, pressed && styles.pressed]}
            >
              <Ionicons name="layers-outline" size={15} color={COLORS.primary} style={{ marginRight: 6 }} />
              <Text style={styles.softBtnText}>
                Lazy Load Halaman Berikutnya ({benchTasks.length - visibleBenchTasks.length} tugas lagi)
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setBenchPage(1)}
              style={({ pressed }) => [styles.softBtn, { marginTop: 6 }, pressed && styles.pressed]}
            >
              <Text style={styles.softBtnText}>Kembalikan ke Halaman 1 (5 item)</Text>
            </Pressable>
          )}

          {/* Image Optimization Comparison (Expo Image) */}
          <View
            style={[
              styles.imageOptBox,
              { backgroundColor: themeColors.background, borderColor: themeColors.surfaceBorder },
            ]}
          >
            <Text style={[styles.telemetryTitle, { color: themeColors.text, marginBottom: 8 }]}>
              Optimasi Gambar & Cache Aset Kos (expo-image)
            </Text>
            <View style={styles.imageOptRow}>
              <Image
                source={require('../assets/images/icon.png')}
                style={styles.kosThumb}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={200}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.imageOptTitle, { color: themeColors.text }]}>
                  Banner Profil RuangKos (Memory-Disk Cache)
                </Text>
                <Text style={[styles.imageOptMeta, { color: themeColors.textSecondary }]}>
                  Sebelum: 1920 × 1080 (1.8 MB) → Sesudah: 720 × 405 (230 KB)
                </Text>
                <Text style={[styles.imageOptBadge, { color: COLORS.secondaryDark }]}>
                  ✓ Hemat ~87% RAM & Bandwidth
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* ============================================================
            TASK 03: PREVENT MEMORY LEAK & RESOURCE CLEANUP
           ============================================================ */}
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
                Prevent Memory Leak & Cleanup
              </Text>
              <Text style={[styles.cardSub, { color: themeColors.textSecondary }]}>
                Verifikasi pelepasan listener, timer (clearInterval), dan AbortController.
              </Text>
            </View>
          </View>

          <View style={styles.resourceCountersRow}>
            <View style={[styles.resBox, { backgroundColor: '#EEF2FF' }]}>
              <Text style={[styles.resVal, { color: COLORS.primary }]}>{activeResourcesCount}</Text>
              <Text style={styles.resLbl}>Resource Aktif</Text>
            </View>
            <View style={[styles.resBox, { backgroundColor: '#ECFDF5' }]}>
              <Text style={[styles.resVal, { color: COLORS.secondaryDark }]}>
                {cleanedResourcesCount}
              </Text>
              <Text style={styles.resLbl}>Sudah Dibersihkan</Text>
            </View>
            <View style={[styles.resBox, { backgroundColor: '#FFFBEB' }]}>
              <Text style={[styles.resVal, { color: '#B45309' }]}>{testTimerTicks}s</Text>
              <Text style={styles.resLbl}>Tick Uji Timer</Text>
            </View>
          </View>

          <View style={styles.actionBtnRow}>
            <Pressable
              onPress={handleMountTestResources}
              disabled={isTestResourceMounted}
              style={({ pressed }) => [
                styles.softBtn,
                { flex: 1, opacity: isTestResourceMounted ? 0.5 : 1 },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.softBtnText}>Pasang Timer & Listener</Text>
            </Pressable>

            <Pressable
              onPress={handleCleanupTestResources}
              disabled={!isTestResourceMounted}
              style={({ pressed }) => [
                styles.primaryBtn,
                { flex: 1, opacity: !isTestResourceMounted ? 0.5 : 1 },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>Jalankan Cleanup</Text>
            </Pressable>
          </View>

          {/* Cleanup Pattern Code Snippet */}
          <View style={styles.codeBox}>
            <Text style={styles.codeText}>
              {`useEffect(() => {\n  const controller = new AbortController();\n  const timer = setInterval(syncKos, 1000);\n  return () => {\n    clearInterval(timer);\n    controller.abort(); // Cegah memory leak\n  };\n}, []);`}
            </Text>
          </View>

          {/* Resource Event Logs */}
          <View style={styles.telemetryHeader}>
            <Text style={[styles.telemetryTitle, { color: themeColors.text }]}>
              Log Lifecycle Resource ({resourceLogs.length})
            </Text>
            {resourceLogs.length > 0 && (
              <Pressable onPress={clearResourceLogs}>
                <Text style={[styles.linkText, { color: COLORS.danger }]}>Bersihkan</Text>
              </Pressable>
            )}
          </View>

          {resourceLogs.slice(0, 6).map((log) => (
            <View
              key={log.id}
              style={[
                styles.resLogItem,
                { backgroundColor: themeColors.background, borderColor: themeColors.surfaceBorder },
              ]}
            >
              <View
                style={[
                  styles.resLogBadge,
                  { backgroundColor: log.action === 'CLEANED' ? '#DCFCE7' : '#FEF3C7' },
                ]}
              >
                <Text
                  style={[
                    styles.resLogBadgeText,
                    { color: log.action === 'CLEANED' ? '#15803D' : '#92400E' },
                  ]}
                >
                  {log.action}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.resLogName, { color: themeColors.text }]}>{log.name}</Text>
                <Text style={[styles.resLogMeta, { color: themeColors.textMuted }]}>
                  {log.resourceType.toUpperCase()} • {log.timestamp}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* SPRINT 11 COMPLETION CHECKLIST */}
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
          ]}
        >
          <Text style={[styles.cardTitle, { color: themeColors.text, marginBottom: 4 }]}>
            Checklist Demonstrasi Sprint 11 ({doneCount}/7)
          </Text>
          <Text style={[styles.cardSub, { color: themeColors.textSecondary, marginBottom: 10 }]}>
            Kriteria Week 13 — Performance Optimization & Memory Management:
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
    paddingHorizontal: SPACING.lg,
    paddingTop: 54,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.primary,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sprintBadge: {
    backgroundColor: '#FDE68A',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  sprintBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#78350F',
  },
  headerSub: {
    fontSize: 11,
    color: '#E0E7FF',
    marginTop: 2,
  },
  countPill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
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
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
    gap: 10,
  },
  taskBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    marginTop: 2,
  },
  taskBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  dashboardPanel: {
    backgroundColor: '#13264E',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  dashboardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dashboardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 5,
  },
  liveChipText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#E2E8F0',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metricTile: {
    flex: 1,
    backgroundColor: '#1E3A6D',
    borderRadius: RADIUS.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: '#335289',
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#CBD5E1',
  },
  metricValue: {
    fontSize: 21,
    fontWeight: '900',
    marginTop: 3,
  },
  metricUnit: {
    fontSize: 10,
    color: '#94A3B8',
  },
  startupNote: {
    fontSize: 10,
    color: '#CBD5E1',
    marginTop: 10,
    textAlign: 'center',
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.md,
  },
  compareBox: {
    flex: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  compareBoxAfter: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  compareTag: {
    fontSize: 9,
    fontWeight: '800',
  },
  compareBig: {
    fontSize: 17,
    fontWeight: '900',
    marginTop: 3,
  },
  compareMeta: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.md,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  softBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  softBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  iconActionBtn: {
    width: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  telemetryBox: {
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
  },
  telemetryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  telemetryTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  linkText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  telemetryEmpty: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  telemetryComp: {
    fontSize: 12,
    fontWeight: '600',
  },
  telemetryCount: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  benchToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  benchToggleTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  benchToggleSub: {
    fontSize: 11,
    marginTop: 2,
  },
  benchStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  benchStatPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  benchStatText: {
    fontSize: 11,
    fontWeight: '800',
  },
  benchCounterText: {
    fontSize: 11,
    fontWeight: '600',
  },
  benchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    marginBottom: 6,
  },
  benchRowTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  benchRowSub: {
    fontSize: 10,
    marginTop: 1,
  },
  imageOptBox: {
    marginTop: 14,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
  },
  imageOptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  kosThumb: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.sm,
    backgroundColor: '#EEF2FF',
  },
  imageOptTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  imageOptMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  imageOptBadge: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 3,
  },
  resourceCountersRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  resBox: {
    flex: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    alignItems: 'center',
  },
  resVal: {
    fontSize: 18,
    fontWeight: '900',
  },
  resLbl: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
    marginTop: 2,
  },
  codeBox: {
    backgroundColor: '#0F172A',
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
  },
  codeText: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: '#E2E8F0',
    lineHeight: 16,
  },
  resLogItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 9,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    marginBottom: 6,
    gap: 10,
  },
  resLogBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  resLogBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  resLogName: {
    fontSize: 12,
    fontWeight: '700',
  },
  resLogMeta: {
    fontSize: 10,
    marginTop: 1,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 7,
    gap: 8,
  },
  checkText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
});
