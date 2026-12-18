/**
 * RuangKos - Async Todo REST API Service (Week 8)
 * Mengimplementasikan operasi asinkron penuh (GET, POST, PATCH, DELETE)
 * Menggunakan host https://jsonplaceholder.typicode.com sesuai penugasan praktik.
 */

export interface AsyncTodo {
  id: number;
  userId: number;
  title: string;
  completed: boolean;
  originalApiTitle?: string;
  category?: string;
  createdAt?: string;
}

const API_BASE_URL = 'https://jsonplaceholder.typicode.com/todos';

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

export const TodoAsyncService = {
  /**
   * 01. TAMPILKAN DATA API (GET /todos?_limit=10)
   * Mengambil daftar tugas dari REST API secara asinkron menggunakan fetch & async/await.
   */
  async getTodos(limit = 10, signal?: AbortSignal): Promise<AsyncTodo[]> {
    console.log(`[REST API GET] Fetching ${API_BASE_URL}?_limit=${limit}...`);
    const response = await fetch(`${API_BASE_URL}?_limit=${limit}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal,
    });

    if (!response.ok) {
      throw new Error(`Gagal memuat tugas dari server: HTTP ${response.status} ${response.statusText}`);
    }

    const rawData: Array<{ userId: number; id: number; title: string; completed: boolean }> = await response.json();
    console.log(`[REST API GET] Berhasil menerima ${rawData.length} data todo dari server.`);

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
    console.log(`[REST API POST] Menambahkan todo baru: "${title}" ke ${API_BASE_URL}...`);
    const payload = {
      title,
      completed: false,
      userId: 1,
    };

    const response = await fetch(API_BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Gagal menambahkan tugas ke server: HTTP ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    console.log(`[REST API POST] Berhasil dibuat dengan id: ${data.id} (HTTP ${response.status})`);

    return {
      id: data.id || Date.now(),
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
    console.log(`[REST API PATCH] Memperbarui status todo #${id} menjadi ${completed} di ${url}...`);

    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ completed }),
    });

    if (!response.ok) {
      throw new Error(`Gagal memperbarui status di server: HTTP ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    console.log(`[REST API PATCH] Berhasil memperbarui todo #${id} (HTTP ${response.status})`, result);
    return true;
  },

  /**
   * FITUR TAMBAHAN: HAPUS TUGAS (DELETE /todos/:id)
   * Menghapus tugas dari server REST API.
   */
  async deleteTodo(id: number): Promise<boolean> {
    const url = `${API_BASE_URL}/${id}`;
    console.log(`[REST API DELETE] Menghapus todo #${id} di ${url}...`);

    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Gagal menghapus tugas dari server: HTTP ${response.status} ${response.statusText}`);
    }

    console.log(`[REST API DELETE] Berhasil menghapus todo #${id} (HTTP ${response.status})`);
    return true;
  },
};

