import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { classifyAppError, HandledAppError } from '../utils/errorHandler';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
  simulatedError?: Error | null;
}

interface ErrorBoundaryState {
  hasError: boolean;
  handledError: HandledAppError | null;
}

/**
 * Root and screen-level Error Boundary for RuangKos.
 * Catches unexpected runtime/render errors without exposing raw stack traces
 * and gives the resident a clean recovery action.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      handledError: null,
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      handledError: classifyAppError(error, 'ErrorBoundary', { log: false }),
    };
  }

  componentDidCatch(error: unknown): void {
    classifyAppError(error, 'ErrorBoundary', { silentConsole: false });
  }

  handleRecover = (): void => {
    this.setState({ hasError: false, handledError: null });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    const simulatedHandled = this.props.simulatedError
      ? classifyAppError(this.props.simulatedError, 'ErrorBoundarySandbox', { log: false })
      : null;

    if (!this.state.hasError && !simulatedHandled) {
      return this.props.children;
    }

    const handled = this.state.handledError || simulatedHandled;

    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.iconBox}>
            <Ionicons name="shield-checkmark-outline" size={30} color={COLORS.danger} />
          </View>
          <Text style={styles.codeBadge}>
            {handled?.code || 'RK-APP-STATE'} • Safe Recovery
          </Text>
          <Text style={styles.title}>
            {this.props.fallbackTitle || handled?.userTitle || 'Terjadi Kendala Tampilan'}
          </Text>
          <Text style={styles.message}>
            {handled?.userMessage ||
              'Terjadi kondisi tidak terduga pada halaman ini. Data piket RuangKos Anda tetap aman.'}
          </Text>
          <Pressable
            onPress={this.handleRecover}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Ionicons name="refresh" size={18} color="#FFFFFF" />
            <Text style={styles.buttonText}>
              {handled?.recoveryLabel || 'Pulihkan Tampilan'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.medium,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  codeBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.danger,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  message: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.lg,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: RADIUS.lg,
    width: '100%',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
