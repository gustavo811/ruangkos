import { APP_CONFIG } from '../config/env';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface SafeLogEntry {
  id: string;
  level: LogLevel;
  scope: string;
  message: string;
  timestamp: string;
}

const MAX_LOG_HISTORY = 40;
let logHistory: SafeLogEntry[] = [];

/**
 * Masks tokens, bearer headers, and push tokens so logs never expose sensitive credentials.
 */
export function maskSensitiveValue(value: string): string {
  if (!value) return '';
  return value
    .replace(/Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/gi, 'Bearer [REDACTED_JWT]')
    .replace(/ExponentPushToken\[[^\]]+\]/gi, 'ExponentPushToken[***MASKED***]')
    .replace(/(password|secret|token|apikey)["']?\s*[:=]\s*["']?[^\s,"'}]+/gi, '$1=[REDACTED]');
}

function recordEntry(level: LogLevel, scope: string, rawMessage: string): void {
  const safeMessage = maskSensitiveValue(rawMessage);
  const entry: SafeLogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    level,
    scope,
    message: safeMessage,
    timestamp: new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
  logHistory = [entry, ...logHistory].slice(0, MAX_LOG_HISTORY);
}

export const AppLogger = {
  debug(scope: string, message: string): void {
    if (!APP_CONFIG.debugMode) return;
    const safe = maskSensitiveValue(message);
    recordEntry('debug', scope, safe);
    console.log(`[${scope}] ${safe}`);
  },

  info(scope: string, message: string): void {
    const safe = maskSensitiveValue(message);
    recordEntry('info', scope, safe);
    if (APP_CONFIG.debugMode) {
      console.log(`[${scope}] ${safe}`);
    }
  },

  warn(scope: string, message: string, emitToConsole = true): void {
    const safe = maskSensitiveValue(message);
    recordEntry('warn', scope, safe);
    if (emitToConsole && APP_CONFIG.debugMode) {
      console.warn(`[${scope}] ${safe}`);
    }
  },

  error(scope: string, message: string, error?: unknown, emitToConsole = true): void {
    const detail = error instanceof Error ? error.message : error ? String(error) : '';
    const combined = detail ? `${message} (${detail})` : message;
    const safe = maskSensitiveValue(combined);
    recordEntry('error', scope, safe);
    // Gunakan console.warn agar error yang sudah ditangani defensif tidak memunculkan RedBox LogBox di Expo Go dev mode.
    if (emitToConsole) {
      console.warn(`[${scope}] ${safe}`);
    }
  },

  getRecentLogs(): SafeLogEntry[] {
    return [...logHistory];
  },

  clearLogs(): void {
    logHistory = [];
  },
};
