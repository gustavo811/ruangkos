import Constants from 'expo-constants';

export type AppEnvironment = 'development' | 'preview' | 'production';

function resolveEnvironment(): AppEnvironment {
  const raw = process.env.EXPO_PUBLIC_APP_ENV?.toLowerCase().trim();
  if (raw === 'production' || raw === 'preview' || raw === 'development') {
    return raw;
  }
  return typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production';
}

function resolveDebugMode(env: AppEnvironment): boolean {
  const explicit = process.env.EXPO_PUBLIC_DEBUG_MODE?.toLowerCase().trim();
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;
  return env === 'development';
}

const activeEnv = resolveEnvironment();
const debugMode = resolveDebugMode(activeEnv);

const DEFAULT_API_URLS: Record<AppEnvironment, string> = {
  development: 'https://dev-api.ruangkos.id/api/v1',
  preview: 'https://staging-api.ruangkos.id/api/v1',
  production: 'https://api.ruangkos.id/api/v1',
};

const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_URL?.trim() || DEFAULT_API_URLS[activeEnv];

const todosApiUrl =
  process.env.EXPO_PUBLIC_TODOS_API_URL?.trim() ||
  'https://jsonplaceholder.typicode.com/todos';

const expoConfig = Constants.expoConfig;

export const APP_CONFIG = {
  appEnv: activeEnv,
  isProduction: activeEnv === 'production',
  isPreview: activeEnv === 'preview',
  isDevelopment: activeEnv === 'development',
  debugMode,
  apiBaseUrl,
  todosApiUrl,
  requestTimeoutMs: 8000,
  identity: {
    name: expoConfig?.name || 'RuangKos',
    slug: expoConfig?.slug || 'ruangkos',
    version: expoConfig?.version || '1.0.0',
    scheme: Array.isArray(expoConfig?.scheme)
      ? expoConfig.scheme[0]
      : expoConfig?.scheme || 'ruangkos',
    androidPackage: expoConfig?.android?.package || 'com.ruangkos.app',
    androidVersionCode: expoConfig?.android?.versionCode ?? 1,
    iosBundleIdentifier: expoConfig?.ios?.bundleIdentifier || 'com.ruangkos.app',
    iosBuildNumber: expoConfig?.ios?.buildNumber || '1',
  },
} as const;

export interface ConfigAuditResult {
  usesHttpsApi: boolean;
  usesHttpsTodos: boolean;
  hasValidAppIdentity: boolean;
  noPublicSecretKeys: boolean;
  debugDisabledInProd: boolean;
  detectedPublicKeys: string[];
}

/**
 * Evaluates current runtime configuration against Sprint 12 security & release checks.
 */
export function runAutomatedConfigAudit(): ConfigAuditResult {
  const publicKeys = Object.keys(process.env || {}).filter((key) =>
    key.startsWith('EXPO_PUBLIC_')
  );
  const forbiddenPattern = /(secret|private|password|api_key|token_key)/i;
  const noPublicSecretKeys = !publicKeys.some((key) => forbiddenPattern.test(key));

  return {
    usesHttpsApi: APP_CONFIG.apiBaseUrl.startsWith('https://'),
    usesHttpsTodos: APP_CONFIG.todosApiUrl.startsWith('https://'),
    hasValidAppIdentity:
      Boolean(APP_CONFIG.identity.name) &&
      APP_CONFIG.identity.androidPackage.includes('.') &&
      APP_CONFIG.identity.iosBundleIdentifier.includes('.') &&
      Boolean(APP_CONFIG.identity.version),
    noPublicSecretKeys,
    debugDisabledInProd: APP_CONFIG.isProduction ? !APP_CONFIG.debugMode : true,
    detectedPublicKeys: publicKeys,
  };
}
