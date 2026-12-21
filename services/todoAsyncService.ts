/**
 * RuangKos - Async Todo REST API Service (Week 8 & Week 14 Production Hardening)
 * Mengimplementasikan operasi asinkron penuh (GET, POST, PATCH, DELETE)
 * dengan timeout guard, response validation, dan controlled diagnostic logging.
 */

import { APP_CONFIG } from '../config/env';
import { AppLogger } from '../utils/logger';
import {
  ApiFailureError,
  InvalidResponseError,
  NetworkTimeoutError,
  validateTodoListResponse,
} from '../utils/errorHandler';

export interface AsyncTodo {
  id: number;
  userId: number;
  title: string;
  completed: boolean;
  originalApiTitle?: string;
  category?: string;
  createdAt?: string;
}

const API_BASE_URL = APP_CONFIG.todosApiUrl;

// Pemetaan judul tugas kebersihan kos agar sesuai dengan tema RuangKos
export const RUANGKOS_THEMED_TASKS: Record<number, { title: string; category: string }> = {
  1: { title: 'Sapu & pel lantai kamar kos bersama', category: 'Kamar' },
  2: { title: 'Kuras bak mandi & sikat lantai toilet kos', category: 'Kamar Mandi' },
  3: { title: 'Buang kantong sampah dapur ke TPS depan', category: 'Sampah' },
  4: { title: 'Bersihkan wastafel & cuci piring menumpuk', category: 'Dapur' },
  5: { title: 'Lap debu meja belajar, rak buku & jendela', category: 'Ruang Tamu' },
  6: { title: 'Rapikan deretan sandal & sepatu depan pintu', category: 'Lorong' },
  7: { title: 'Beli isi ulang sabun cuci piring & cairan pel', category: 'Belanja' },
  8: { title: 'Ganti seprai kasur & jemur bantal di balkon', category: 'Kamar' },
  9: { title: 'Keluarkan makanan basi & bersihkan kulkas', category: 'Dapur' },
  10: { title: 'Periksa gembok pagar kos & lampu teras luar', category: 'Keamanan' },
};

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, APP_CONFIG.requestTimeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new ApiFailureError(response.status);
    }
    return response;
  } catch (err) {
    if (timedOut) {
      throw new NetworkTimeoutError();
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof ApiFailureError || err instanceof InvalidResponseError) {
      throw err;
    }
    throw new NetworkTimeoutError();
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const TodoAsyncService = {
  /**
   * 01. TAMPILKAN DATA API (GET /todos?_limit=10)
   * Mengambil daftar tugas dari REST API secara asinkron dengan timeout & schema validation.
   */
  async getTodos(limit = 10, signal?: AbortSignal): Promise<AsyncTodo[]> {
    AppLogger.debug('TodoAsyncService', `GET ${API_BASE_URL}?_limit=${limit}`);
    const response = await fetchWithTimeout(
      `${API_BASE_URL}?_limit=${limit}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      },
      signal
    );

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new InvalidResponseError();
    }

    const rawData = validateTodoListResponse(json);
    AppLogger.debug('TodoAsyncService', `Menerima ${rawData.length} item todo tervalidasi.`);

    return rawData.map((item) => {
      const themed = RUANGKOS_THEMED_TASKS[item.id];
      return {
        id: item.id,
        userId: item.userId,
        title: themed ? themed.title : item.title,
        originalApiTitle: item.title,
        completed: item.completed,
        category: themed ? themed.category : 'Umum',
        createdAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      };
    });
  },

  /**
   * 03. MENAMBAHKAN TODO (POST /todos)
   * Mengirim data tugas kebersihan baru ke REST API melalui metode POST.
   */
  async createTodo(title: string, category = 'Tugas Baru'): Promise<AsyncTodo> {
    AppLogger.debug('TodoAsyncService', `POST todo baru "${title}"`);
    const payload = {
      title,
      completed: false,
      userId: 1,
    };

    const response = await fetchWithTimeout(API_BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    let data: { id?: unknown };
    try {
      data = await response.json();
    } catch {
      throw new InvalidResponseError();
    }

    AppLogger.debug('TodoAsyncService', `POST berhasil (HTTP ${response.status})`);

    return {
      id: typeof data?.id === 'number' ? data.id : Date.now(),
      userId: 1,
      title,
      originalApiTitle: title,
      completed: false,
      category,
      createdAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };
  },

  /**
   * 04. UBAH STATUS TUGAS (PATCH /todos/:id)
   * Memperbarui status selesai/belum selesai tugas secara dinamis melalui server REST API.
   */
  async updateTodoStatus(id: number, completed: boolean): Promise<boolean> {
    const url = `${API_BASE_URL}/${id}`;
    AppLogger.debug('TodoAsyncService', `PATCH todo #${id} -> ${completed}`);

    const response = await fetchWithTimeout(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ completed }),
    });

    await response.json().catch(() => ({}));
    return true;
  },

  /**
   * FITUR TAMBAHAN: HAPUS TUGAS (DELETE /todos/:id)
   * Menghapus tugas dari server REST API.
   */
  async deleteTodo(id: number): Promise<boolean> {
    const url = `${API_BASE_URL}/${id}`;
    AppLogger.debug('TodoAsyncService', `DELETE todo #${id}`);

    await fetchWithTimeout(url, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
      },
    });

    return true;
  },
};
