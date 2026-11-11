/**
 * CONTOH IMPLEMENTASI LENGKAP: "FROM RELIABLE API"
 * Framework: React Native / Expo (JavaScript / TypeScript)
 * 
 * Menangani 5 UI States Utama:
 * 1. LOADING: Menampilkan indikator loading saat proses fetch berlangsung
 * 2. SUCCESS (2xx): Menampilkan data ketika response.ok bernilai true
 * 3. ERROR (4xx/5xx/Timeout): Menampilkan pesan error spesifik + tombol "Coba Lagi" (Retry)
 * 4. EMPTY: Menampilkan tampilan khusus saat data kosong (misal array kosong)
 * 5. OFFLINE: Menampilkan peringatan koneksi terputus + tombol "Coba Lagi" (Retry)
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  Pressable,
  FlatList,
  StyleSheet,
  SafeAreaView,
} from 'react-native';

// URL API Target (bisa diganti dengan endpoint API Anda)
const API_URL = 'https://api.ruangkos.id/api/v1/tasks';
const REQUEST_TIMEOUT_MS = 6000; // 6 detik batas waktu timeout

export default function ReliableApiExampleScreen() {
  // ==========================================
  // 1. STATE MANAGEMENT SEDERHANA
  // ==========================================
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // { message, statusCode, isTimeout, isOffline }
  const [isOffline, setIsOffline] = useState(false);

  // ==========================================
  // 2. FUNGSI FETCH DENGAN TRY-CATCH-FINALLY
  // ==========================================
  const fetchData = useCallback(async () => {
    // A. Atur state awal saat memulai request (LOADING STATE)
    setLoading(true);
    setError(null);
    setIsOffline(false);

    // B. Setup AbortController untuk menangani TIMEOUT
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort(); // Membatalkan request jika melebihi batas waktu
    }, REQUEST_TIMEOUT_MS);

    try {
      // C. Lakukan request HTTP menggunakan fetch
      const response = await fetch(API_URL, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer YOUR_JWT_TOKEN_HERE',
        },
        signal: controller.signal, // Hubungkan sinyal timeout ke fetch
      });

      // D. Pengecekan response.ok dan HTTP Status Code
      if (!response.ok) {
        let serverErrorMsg = '';
        try {
          const errorJson = await response.json();
          serverErrorMsg = errorJson.message || errorJson.error;
        } catch {
          // Response bukan JSON
        }

        // Klasifikasi pesan berdasarkan kode status HTTP
        let friendlyMessage = 'Terjadi kesalahan pada server.';
        if (response.status === 400) {
          friendlyMessage = 'Permintaan tidak valid (Bad Request 400).';
        } else if (response.status === 401) {
          friendlyMessage = 'Sesi masuk telah berakhir. Silakan login kembali (Unauthorized 401).';
        } else if (response.status === 403) {
          friendlyMessage = 'Akses ditolak (Forbidden 403).';
        } else if (response.status === 404) {
          friendlyMessage = 'Data atau endpoint tidak ditemukan (Not Found 404).';
        } else if (response.status >= 500) {
          friendlyMessage = 'Gangguan pada server internal (Server Error 500). Mohon coba beberapa saat lagi.';
        }

        // Lempar error ke blok catch
        const errorObj = new Error(serverErrorMsg || friendlyMessage);
        errorObj.statusCode = response.status;
        throw errorObj;
      }

      // E. Parse data JSON ketika sukses (HTTP 2xx)
      const jsonResult = await response.json();
      setData(Array.isArray(jsonResult) ? jsonResult : jsonResult.data || []);

    } catch (err) {
      // ==========================================
      // E. PENANGANAN ERROR & OFFLINE
      // ==========================================
      if (err.name === 'AbortError') {
        // Terjadi Timeout karena koneksi lambat
        setError({
          message: `Koneksi waktu habis (${REQUEST_TIMEOUT_MS / 1000} detik). Server lambat merespons.`,
          isTimeout: true,
        });
      } else if (
        err.message?.includes('Network request failed') ||
        err.message?.includes('Failed to fetch') ||
        err instanceof TypeError
      ) {
        // Terjadi Network Error / Perangkat Offline
        setIsOffline(true);
        setError({
          message: 'Koneksi internet terputus. Pastikan data seluler atau Wi-Fi Anda aktif.',
          isOffline: true,
        });
      } else {
        // Error HTTP atau error logika lainnya
        setError({
          message: err.message || 'Terjadi kesalahan sistem yang tidak terduga.',
          statusCode: err.statusCode || 500,
        });
      }
    } finally {
      // ==========================================
      // F. BLOK FINALLY (Selalu Dijalankan)
      // ==========================================
      clearTimeout(timeoutId); // Bersihkan timer timeout
      setLoading(false);       // Hentikan status loading
    }
  }, []);

  // Jalankan saat layar pertama kali dibuka
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ==========================================
  // 3. UI RENDERING BERDASARKAN 5 STATES
  // ==========================================

  // --- 1. LOADING STATE ---
  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingTitle}>Memuat data... Mohon tunggu sebentar</Text>
        <Text style={styles.loadingSub}>Sedang mengambil data terbaru dari server</Text>
      </View>
    );
  }

  // --- 2. OFFLINE STATE ---
  if (isOffline) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.stateIcon}>📡</Text>
        <Text style={[styles.stateTitle, { color: '#DC2626' }]}>Tidak Ada Koneksi Internet</Text>
        <Text style={styles.stateSub}>
          Perangkat Anda sedang offline. Mohon periksa jaringan Wi-Fi atau paket data seluler Anda.
        </Text>
        <Pressable style={[styles.button, { backgroundColor: '#DC2626' }]} onPress={fetchData}>
          <Text style={styles.buttonText}>Coba Lagi (Retry)</Text>
        </Pressable>
      </View>
    );
  }

  // --- 3. ERROR STATE (4xx / 5xx / Timeout) ---
  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.stateIcon}>{error.isTimeout ? '⏱️' : '⚠️'}</Text>
        <Text style={[styles.stateTitle, { color: '#B91C1C' }]}>
          {error.isTimeout ? 'Batas Waktu Habis' : `Terjadi Kesalahan (${error.statusCode || 'Error'})`}
        </Text>
        <Text style={styles.stateSub}>{error.message}</Text>
        <Pressable style={styles.button} onPress={fetchData}>
          <Text style={styles.buttonText}>Coba Lagi (Retry)</Text>
        </Pressable>
      </View>
    );
  }

  // --- 4. EMPTY STATE ---
  if (!data || data.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.stateIcon}>📭</Text>
        <Text style={styles.stateTitle}>Belum Ada Data</Text>
        <Text style={styles.stateSub}>
          Data saat ini masih kosong atau belum tersedia di server.
        </Text>
        <Pressable style={[styles.button, styles.secondaryButton]} onPress={fetchData}>
          <Text style={[styles.buttonText, { color: '#4F46E5' }]}>Perbarui Halaman</Text>
        </Pressable>
      </View>
    );
  }

  // --- 5. SUCCESS STATE (2xx) ---
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Daftar Tugas Kebersihan</Text>
        <Text style={styles.headerSub}>Berhasil memuat {data.length} item data</Text>
      </View>

      <FlatList
        data={data}
        keyExtractor={(item, index) => item.id || String(index)}
        contentContainerStyle={styles.listContent}
        onRefresh={fetchData}
        refreshing={loading}
        renderItem={({ item }) => (
          <View style={styles.itemCard}>
            <Text style={styles.itemTitle}>{item.title || 'Tugas Kebersihan'}</Text>
            <Text style={styles.itemSub}>{item.notes || 'Jadwal rutin kos'}</Text>
            <Text style={styles.itemCategory}>{item.category || 'Umum'}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

// ==========================================
// 4. STYLING UI SEDERHANA & BERSIH
// ==========================================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
  },
  header: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  loadingTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
    marginTop: 14,
    textAlign: 'center',
  },
  loadingSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  stateIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 6,
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
    maxWidth: 280,
  },
  button: {
    backgroundColor: '#4F46E5',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  secondaryButton: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  listContent: {
    padding: 16,
  },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  itemSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  itemCategory: {
    fontSize: 11,
    color: '#4F46E5',
    fontWeight: '600',
    marginTop: 6,
  },
});
