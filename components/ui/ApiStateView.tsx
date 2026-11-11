import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ApiErrorDetail, ApiUiState } from '../../types';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';

// ============================================================================
// 1. LOADING STATE COMPONENT (Reusable)
// ============================================================================
export interface LoadingViewProps {
  loadingMessage?: string;
  subtitle?: string;
}

export const LoadingView: React.FC<LoadingViewProps> = ({
  loadingMessage = 'Memuat data... Mohon tunggu sebentar',
  subtitle = 'Menghubungkan ke endpoint server RuangKos...',
}) => {
  return (
    <View style={styles.centerContainer}>
      <View style={styles.loadingCard}>
        <View style={styles.loadingIconCircle}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
        <Text style={styles.loadingTitle}>{loadingMessage}</Text>
        <Text style={styles.loadingSub}>{subtitle}</Text>
      </View>
    </View>
  );
};

// ============================================================================
// 2. OFFLINE STATE COMPONENT (Reusable)
// ============================================================================
export interface OfflineViewProps {
  message?: string;
  onRetry?: () => void;
}

export const OfflineView: React.FC<OfflineViewProps> = ({
  message = 'Aplikasi tidak dapat menjangkau server. Mohon periksa kembali koneksi Wi-Fi atau jaringan seluler perangkat Anda.',
  onRetry,
}) => {
  return (
    <View style={styles.centerContainer}>
      <View style={[styles.stateCard, styles.offlineCard]}>
        <View style={[styles.iconCircle, { backgroundColor: '#FEE2E2' }]}>
          <Ionicons name="cloud-offline" size={32} color="#DC2626" />
        </View>

        <View style={styles.badgeOffline}>
          <Text style={styles.badgeOfflineText}>OFFLINE MODE</Text>
        </View>

        <Text style={styles.stateTitle}>Tidak Ada Koneksi Internet</Text>
        <Text style={styles.stateSub}>{message}</Text>

        {onRetry && (
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [
              styles.retryButton,
              { backgroundColor: '#DC2626' },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="refresh" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.retryButtonText}>Coba Lagi (Retry)</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

// ============================================================================
// 3. ERROR STATE COMPONENT (Reusable for 4xx / 5xx / Timeout)
// ============================================================================
export interface ErrorViewProps {
  error?: ApiErrorDetail | null;
  onRetry?: () => void;
}

export const ErrorView: React.FC<ErrorViewProps> = ({
  error,
  onRetry,
}) => {
  const isTimeout = error?.isTimeout;
  const statusCode = error?.statusCode;

  return (
    <View style={styles.centerContainer}>
      <View style={[styles.stateCard, styles.errorCard]}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: isTimeout ? '#FEF3C7' : '#FEE2E2' },
          ]}
        >
          <Ionicons
            name={isTimeout ? 'time-outline' : 'alert-circle'}
            size={34}
            color={isTimeout ? '#D97706' : '#DC2626'}
          />
        </View>

        <View
          style={[
            styles.badgeError,
            isTimeout && { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' },
          ]}
        >
          <Text
            style={[
              styles.badgeErrorText,
              isTimeout && { color: '#B45309' },
            ]}
          >
            {isTimeout
              ? 'REQUEST TIMEOUT'
              : statusCode
              ? `HTTP STATUS ${statusCode}`
              : 'SERVER ERROR'}
          </Text>
        </View>

        <Text style={styles.stateTitle}>
          {isTimeout ? 'Batas Waktu Habis' : 'Gagal Memuat Data'}
        </Text>

        <Text style={styles.stateSub}>
          {error?.message ||
            'Terjadi kendala saat berkomunikasi dengan server. Silakan coba kembali.'}
        </Text>

        {error?.technicalDetails && (
          <View style={styles.techDetailsBox}>
            <Text style={styles.techDetailsText}>{error.technicalDetails}</Text>
          </View>
        )}

        {onRetry && (
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [
              styles.retryButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="refresh" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.retryButtonText}>Coba Lagi (Retry)</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

// ============================================================================
// 4. EMPTY STATE COMPONENT (Reusable)
// ============================================================================
export interface EmptyViewProps {
  title?: string;
  message?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onAction?: () => void;
  actionLabel?: string;
}

export const EmptyView: React.FC<EmptyViewProps> = ({
  title = 'Belum Ada Data',
  message = 'Data saat ini belum tersedia di server.',
  icon = 'file-tray-outline',
  onAction,
  actionLabel = 'Segarkan Data',
}) => {
  return (
    <View style={styles.centerContainer}>
      <View style={[styles.stateCard, styles.emptyCard]}>
        <View style={[styles.iconCircle, { backgroundColor: '#EEF2FF' }]}>
          <Ionicons name={icon} size={32} color={COLORS.primary} />
        </View>

        <Text style={styles.stateTitle}>{title}</Text>
        <Text style={styles.stateSub}>{message}</Text>

        {onAction && (
          <Pressable
            onPress={onAction}
            style={({ pressed }) => [
              styles.emptyActionButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="refresh-outline" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
            <Text style={styles.emptyActionText}>{actionLabel}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

// ============================================================================
// 5. UNIFIED API STATE VIEW (Orchestrator)
// ============================================================================
export interface ApiStateViewProps {
  uiState: ApiUiState;
  error?: ApiErrorDetail | null;
  isOffline?: boolean;
  onRetry?: () => void;
  loadingMessage?: string;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyIcon?: keyof typeof Ionicons.glyphMap;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
  children: React.ReactNode;
}

export const ApiStateView: React.FC<ApiStateViewProps> = ({
  uiState,
  error,
  isOffline = false,
  onRetry,
  loadingMessage = 'Memuat data... Mohon tunggu sebentar',
  emptyTitle = 'Belum Ada Data',
  emptyMessage = 'Data saat ini belum tersedia di server.',
  emptyIcon = 'file-tray-outline',
  onEmptyAction,
  emptyActionLabel = 'Muat Ulang',
  children,
}) => {
  // 1. LOADING STATE
  if (uiState === 'loading') {
    return <LoadingView loadingMessage={loadingMessage} />;
  }

  // 2. OFFLINE STATE
  if (uiState === 'offline' || isOffline) {
    return <OfflineView message={error?.message} onRetry={onRetry} />;
  }

  // 3. ERROR STATE (4xx / 5xx / Timeout)
  if (uiState === 'error') {
    return <ErrorView error={error} onRetry={onRetry} />;
  }

  // 4. EMPTY STATE
  if (uiState === 'empty') {
    return (
      <EmptyView
        title={emptyTitle}
        message={emptyMessage}
        icon={emptyIcon}
        onAction={onEmptyAction || onRetry}
        actionLabel={emptyActionLabel}
      />
    );
  }

  // 5. SUCCESS STATE (2xx)
  return <>{children}</>;
};

const styles = StyleSheet.create({
  centerContainer: {
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.medium,
  },
  loadingIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  loadingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 4,
  },
  loadingSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  stateCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.medium,
  },
  offlineCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
  },
  errorCard: {
    borderLeftWidth: 4,
    borderLeftColor: COLORS.danger,
  },
  emptyCard: {
    borderLeftWidth: 4,
    borderLeftColor: COLORS.primary,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  badgeOffline: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  badgeOfflineText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#DC2626',
  },
  badgeError: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  badgeErrorText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#DC2626',
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 6,
  },
  stateSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: SPACING.md,
  },
  techDetailsBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    marginBottom: SPACING.md,
  },
  techDetailsText: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontFamily: 'monospace',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    ...SHADOWS.small,
  },
  retryButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  emptyActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.97 }],
  },
});
