import { ApiErrorDetail, ApiUiState, ApiResponse } from '../types';
import { SecureStorage, STORAGE_KEYS } from './storageService';
import { createBearerAuthHeader } from './jwtService';

/**
 * Configuration options for reliable API request
 */
export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  attachAuthToken?: boolean;
  requireHttps?: boolean;
}

/**
 * Custom Error Classes for explicit categorization
 */
export class TimeoutError extends Error {
  constructor(message = 'Batas waktu koneksi habis (Request Timeout). Server membutuhkan waktu terlalu lama untuk merespons.') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export class OfflineError extends Error {
  constructor(message = 'Tidak ada koneksi internet. Pastikan Wi-Fi atau data seluler Anda aktif.') {
    super(message);
    this.name = 'OfflineError';
  }
}

export class HttpError extends Error {
  statusCode: number;
  statusText: string;
  responseBody?: any;

  constructor(statusCode: number, statusText: string, message?: string, responseBody?: any) {
    super(message || `Request gagal dengan status HTTP ${statusCode}: ${statusText}`);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.statusText = statusText;
    this.responseBody = responseBody;
  }
}

/**
 * Helper to produce user-friendly error messages based on HTTP Status Code
 */
export function getFriendlyErrorMessage(statusCode: number, serverMessage?: string): string {
  if (serverMessage && serverMessage.trim().length > 0) {
    return serverMessage;
  }

  switch (statusCode) {
    case 400:
      return 'Permintaan data tidak valid (Bad Request 400). Periksa parameter yang dikirim.';
    case 401:
      return 'Sesi masuk Anda telah kedaluwarsa atau tidak terotorisasi (Unauthorized 401). Silakan masuk kembali.';
    case 403:
      return 'Akses ditolak (Forbidden 403). Anda tidak memiliki izin untuk melihat data ini.';
    case 404:
      return 'Data atau endpoint yang diminta tidak ditemukan di server (Not Found 404).';
    case 408:
      return 'Waktu permintaan habis di sisi server (Request Timeout 408).';
    case 500:
      return 'Terjadi gangguan internal pada server (Internal Server Error 500). Silakan coba beberapa saat lagi.';
    case 502:
      return 'Server gateway menerima respons tidak valid dari upstream (Bad Gateway 502).';
    case 503:
      return 'Layanan server sedang sibuk atau dalam pemeliharaan (Service Unavailable 503).';
    case 504:
      return 'Waktu respons server gateway habis (Gateway Timeout 504).';
    default:
      if (statusCode >= 400 && statusCode < 500) {
        return `Terjadi kesalahan pada permintaan klien (Kode ${statusCode}).`;
      }
      if (statusCode >= 500) {
        return `Terjadi kesalahan pada sistem server (Kode ${statusCode}).`;
      }
      return `Gagal memuat data (Kode ${statusCode}).`;
  }
}

/**
 * Secure Request Interceptor (Sprint 04):
 * Automatically retrieves the access token from hardware-encrypted SecureStorage
 * and attaches `Authorization: Bearer <token>` to outgoing HTTPS requests.
 */
export async function applySecureRequestInterceptor(
  url: string,
  options: RequestOptions = {}
): Promise<RequestInit> {
  const {
    attachAuthToken = true,
    requireHttps = true,
    headers: customHeaders,
    ...restOptions
  } = options;

  if (requireHttps && !url.startsWith('https://')) {
    throw new HttpError(
      400,
      'Insecure Protocol',
      'Koneksi API harus menggunakan HTTPS (TLS) demi keamanan data dalam perjalanan.'
    );
  }

  const mergedHeaders = new Headers(customHeaders);
  if (!mergedHeaders.has('Accept')) {
    mergedHeaders.set('Accept', 'application/json');
  }

  if (attachAuthToken && !mergedHeaders.has('Authorization')) {
    const token = await SecureStorage.getItem(STORAGE_KEYS.SECURE_TOKEN);
    if (token) {
      mergedHeaders.set('Authorization', createBearerAuthHeader(token));
    }
  }

  return {
    ...restOptions,
    headers: mergedHeaders,
  };
}

/**
 * RELIABLE FETCH FUNCTION
 * 
 * Implements:
 * 1. Secure Request Interceptor (HTTPS check + SecureStorage Bearer Token injection)
 * 2. AbortController for timeout handling
 * 3. Offline / Network Error detection
 * 4. response.ok and status code validation
 * 5. Structured try-catch-finally pattern
 */
export async function reliableFetch<T = any>(
  url: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const {
    timeoutMs = 8000,
    ...rest
  } = options;

  // 1. Deteksi kondisi offline secara nyata
  if (typeof navigator !== 'undefined' && 'onLine' in navigator && !navigator.onLine) {
    throw new OfflineError('Tidak ada koneksi internet. Pastikan Wi-Fi atau data seluler Anda aktif.');
  }

  // 2. Jalankan Secure Request Interceptor (HTTPS + Bearer Token dari SecureStorage)
  const interceptedOptions = await applySecureRequestInterceptor(url, rest);

  // 3. Setup AbortController untuk Timeout Handling
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    // 4. Eksekusi fetch dengan abort signal & intercepted headers
    let response: Response;
    try {
      response = await fetch(url, {
        ...interceptedOptions,
        signal: controller.signal,
      });
    } catch (networkErr: any) {
      // Tangkap AbortError sebagai Timeout
      if (networkErr.name === 'AbortError') {
        throw new TimeoutError(
          `Batas waktu koneksi (${timeoutMs / 1000} detik) terlampaui. Server tidak merespons.`
        );
      }

      // Tangkap network error / offline saat request gagal
      if (
        networkErr instanceof TypeError ||
        networkErr.message?.includes('Network request failed') ||
        networkErr.message?.includes('Failed to fetch')
      ) {
        throw new OfflineError(
          'Gagal terhubung ke jaringan. Pastikan koneksi internet Anda aktif dan stabil.'
        );
      }

      throw networkErr;
    }

    // 5. Inspect response.ok and HTTP Status Code
    if (!response.ok) {
      let errorBody: any = null;
      let errorMsg = '';
      try {
        errorBody = await response.json();
        errorMsg = errorBody.message || errorBody.error;
      } catch {
        // Not a JSON response
      }

      const friendlyMsg = getFriendlyErrorMessage(response.status, errorMsg);
      throw new HttpError(response.status, response.statusText, friendlyMsg, errorBody);
    }

    // 6. Parse 2xx Successful Response
    let data: T;
    try {
      data = (await response.json()) as T;
    } catch {
      data = null as any;
    }

    return {
      success: true,
      statusCode: response.status,
      data,
    };
  } finally {
    // 7. Clear timeout timer to prevent resource leak
    clearTimeout(timeoutId);
  }
}
