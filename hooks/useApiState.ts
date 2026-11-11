import { useState, useCallback, useEffect, useRef } from 'react';
import { ApiErrorDetail, ApiUiState } from '../types';
import {
  HttpError,
  OfflineError,
  TimeoutError,
} from '../services/reliableApiClient';

export interface UseApiStateReturn<T> {
  data: T | null;
  loading: boolean;
  error: ApiErrorDetail | null;
  isOffline: boolean;
  uiState: ApiUiState;
  statusCode: number | null;
  execute: () => Promise<T | null>;
  retry: () => Promise<T | null>;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
  reset: () => void;
}

/**
 * useApiState
 * 
 * Manages the 5 core UI States:
 * 1. LOADING: Request is actively executing.
 * 2. SUCCESS (2xx): Data successfully received and populated.
 * 3. ERROR (4xx/5xx/Timeout): Server error, bad request, or timeout occurred.
 * 4. EMPTY: Request succeeded, but data list is empty.
 * 5. OFFLINE: Device is disconnected from internet.
 */
export function useApiState<T = any>(
  asyncFetchFn: () => Promise<T>,
  options: {
    autoFetch?: boolean;
    checkIsEmpty?: (data: T) => boolean;
  } = {}
): UseApiStateReturn<T> {
  const { autoFetch = true, checkIsEmpty } = options;

  // Stable refs to prevent infinite re-render loops when functions are defined in render bodies
  const asyncFetchRef = useRef(asyncFetchFn);
  asyncFetchRef.current = asyncFetchFn;

  const checkEmptyRef = useRef(checkIsEmpty);
  checkEmptyRef.current = checkIsEmpty;

  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(autoFetch);
  const [error, setError] = useState<ApiErrorDetail | null>(null);
  const [uiState, setUiState] = useState<ApiUiState>(autoFetch ? 'loading' : 'empty');
  const [statusCode, setStatusCode] = useState<number | null>(null);

  const execute = useCallback(async (): Promise<T | null> => {
    // 1. Enter LOADING STATE
    setLoading(true);
    setError(null);
    setUiState('loading');

    try {
      // 2. Execute Async API Request using latest stable ref
      const result = await asyncFetchRef.current();

      // 3. Check for Empty Data
      const defaultCheck = (val: T): boolean => {
        if (val === null || val === undefined) return true;
        if (Array.isArray(val) && val.length === 0) return true;
        if (typeof val === 'object' && Object.keys(val as any).length === 0) return true;
        return false;
      };

      const isEmpty = checkEmptyRef.current ? checkEmptyRef.current(result) : defaultCheck(result);

      if (isEmpty) {
        setData(result);
        setStatusCode(200);
        setUiState('empty');
        return result;
      }

      // 4. Enter SUCCESS STATE (2xx)
      setData(result);
      setStatusCode(200);
      setUiState('success');
      return result;
    } catch (err: any) {
      // 5. Handle and categorize Errors into OFFLINE, TIMEOUT, or HTTP ERROR
      let errorDetail: ApiErrorDetail;

      if (err instanceof OfflineError || err.name === 'OfflineError') {
        errorDetail = {
          message: err.message || 'Tidak ada koneksi internet. Pastikan perangkat terhubung ke Wi-Fi atau Data Seluler.',
          isOffline: true,
          technicalDetails: 'Network unreachable / Offline mode active',
        };
        setUiState('offline');
      } else if (err instanceof TimeoutError || err.name === 'TimeoutError' || err.name === 'AbortError') {
        errorDetail = {
          message: err.message || 'Waktu koneksi habis (Timeout). Server tidak merespons dalam batas waktu yang ditentukan.',
          isTimeout: true,
          technicalDetails: 'AbortController timeout triggered',
        };
        setUiState('error');
      } else if (err instanceof HttpError) {
        errorDetail = {
          message: err.message,
          statusCode: err.statusCode,
          technicalDetails: `HTTP ${err.statusCode} - ${err.statusText}`,
        };
        setStatusCode(err.statusCode);
        setUiState('error');
      } else {
        errorDetail = {
          message: err.message || 'Terjadi kesalahan sistem yang tidak terduga. Silakan coba kembali.',
          technicalDetails: String(err),
        };
        setUiState('error');
      }

      setError(errorDetail);
      setData(null);
      return null;
    } finally {
      // 6. Guarantee loading is terminated via finally block
      setLoading(false);
    }
  }, []);

  const retry = useCallback(() => {
    return execute();
  }, [execute]);

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setLoading(false);
    setStatusCode(null);
    setUiState('empty');
  }, []);

  useEffect(() => {
    if (autoFetch) {
      void execute();
    }
  }, [autoFetch, execute]);

  const isOffline = uiState === 'offline' || !!error?.isOffline;

  return {
    data,
    loading,
    error,
    isOffline,
    uiState,
    statusCode,
    execute,
    retry,
    setData,
    reset,
  };
}
