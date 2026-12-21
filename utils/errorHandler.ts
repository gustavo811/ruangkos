import { AppLogger } from './logger';

export type ErrorCategory =
  | 'network_timeout'
  | 'api_failure'
  | 'invalid_response'
  | 'unexpected_state';

export interface HandledAppError {
  category: ErrorCategory;
  code: string;
  userTitle: string;
  userMessage: string;
  recoveryLabel: string;
  canRetry: boolean;
  safeDiagnostic: string;
}

export class NetworkTimeoutError extends Error {
  constructor(message = 'Koneksi ke server RuangKos melewati batas waktu.') {
    super(message);
    this.name = 'NetworkTimeoutError';
  }
}

export class ApiFailureError extends Error {
  statusCode: number;
  constructor(statusCode: number, message?: string) {
    super(message || `Server mengembalikan status HTTP ${statusCode}.`);
    this.name = 'ApiFailureError';
    this.statusCode = statusCode;
  }
}

export class InvalidResponseError extends Error {
  constructor(message = 'Format data dari server tidak sesuai skema yang diharapkan.') {
    super(message);
    this.name = 'InvalidResponseError';
  }
}

export class UnexpectedStateError extends Error {
  constructor(message = 'Aplikasi menemui kondisi state yang tidak terduga.') {
    super(message);
    this.name = 'UnexpectedStateError';
  }
}

export interface ClassifyErrorOptions {
  log?: boolean;
  silentConsole?: boolean;
}

/**
 * 4-step error pipeline (Detect -> Classify -> Inform user -> Recover).
 * Never exposes raw stack traces or internal endpoints to the end user.
 */
export function classifyAppError(
  error: unknown,
  scope = 'RuangKos',
  options?: ClassifyErrorOptions
): HandledAppError {
  const shouldLog = options?.log !== false;
  const emitToConsole = !options?.silentConsole;

  if (
    error instanceof NetworkTimeoutError ||
    (error instanceof Error &&
      (error.name === 'TimeoutError' ||
        error.name === 'NetworkTimeoutError' ||
        /timeout|timed out|network request failed/i.test(error.message)))
  ) {
    const handled: HandledAppError = {
      category: 'network_timeout',
      code: 'RK-NET-TIMEOUT',
      userTitle: 'Koneksi Bermasalah',
      userMessage: 'Koneksi bermasalah atau terlalu lama merespons. Periksa jaringan lalu coba lagi.',
      recoveryLabel: 'Coba Lagi',
      canRetry: true,
      safeDiagnostic: `${scope}: Request timeout atau koneksi terputus.`,
    };
    if (shouldLog) AppLogger.warn(scope, handled.safeDiagnostic, emitToConsole);
    return handled;
  }

  if (error instanceof ApiFailureError || (error instanceof Error && error.name === 'HttpError')) {
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    const retryable = status >= 500 || status === 408 || status === 429;
    const handled: HandledAppError = {
      category: 'api_failure',
      code: `RK-API-${status}`,
      userTitle: 'Layanan Sedang Bermasalah',
      userMessage:
        status === 401 || status === 403
          ? 'Sesi Anda perlu diperbarui sebelum mengakses data kos. Silakan masuk ulang.'
          : 'Layanan jadwal kos sedang mengalami gangguan sementara. Silakan coba kembali.',
      recoveryLabel: retryable ? 'Muat Ulang' : 'Kembali',
      canRetry: retryable,
      safeDiagnostic: `${scope}: HTTP ${status} response diterima.`,
    };
    if (shouldLog) AppLogger.error(scope, handled.safeDiagnostic, undefined, emitToConsole);
    return handled;
  }

  if (
    error instanceof InvalidResponseError ||
    (error instanceof SyntaxError && /json/i.test(error.message))
  ) {
    const handled: HandledAppError = {
      category: 'invalid_response',
      code: 'RK-DATA-INVALID',
      userTitle: 'Data Tidak Sesuai',
      userMessage: 'Data jadwal kos belum dapat ditampilkan karena format tidak valid. Coba muat ulang.',
      recoveryLabel: 'Gunakan Cache / Muat Ulang',
      canRetry: true,
      safeDiagnostic: `${scope}: Respons API gagal melewati validasi skema.`,
    };
    if (shouldLog) AppLogger.warn(scope, handled.safeDiagnostic, emitToConsole);
    return handled;
  }

  const handled: HandledAppError = {
    category: 'unexpected_state',
    code: 'RK-APP-STATE',
    userTitle: 'Terjadi Kendala',
    userMessage: 'Terjadi kendala tidak terduga pada halaman ini. Silakan kembali atau muat ulang tampilan.',
    recoveryLabel: 'Pulihkan Tampilan',
    canRetry: true,
    safeDiagnostic: `${scope}: Kondisi state tidak terduga ditangani secara defensif.`,
  };
  if (shouldLog) AppLogger.error(scope, handled.safeDiagnostic, error, emitToConsole);
  return handled;
}

/**
 * Validates raw REST todo array items to guard against malformed API payloads.
 */
export function validateTodoListResponse(
  data: unknown
): Array<{ userId: number; id: number; title: string; completed: boolean }> {
  if (!Array.isArray(data)) {
    throw new InvalidResponseError('Payload daftar tugas bukan berupa array.');
  }
  const validItems = data.filter(
    (item): item is { userId: number; id: number; title: string; completed: boolean } =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as { id?: unknown }).id === 'number' &&
      typeof (item as { title?: unknown }).title === 'string' &&
      typeof (item as { completed?: unknown }).completed === 'boolean'
  );
  if (data.length > 0 && validItems.length === 0) {
    throw new InvalidResponseError('Seluruh item tugas dari server tidak memiliki field wajib.');
  }
  return validItems;
}
