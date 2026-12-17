# RuangKos – Aplikasi Jadwal Kebersihan Kos

## Masalah
Mahasiswa yang tinggal di kos sering lupa jadwal membersihkan kamar, membuang sampah, mengepel, atau membersihkan kamar mandi. Jika tinggal bersama teman sekamar, pembagian tugas kebersihan juga sering tidak jelas sehingga kamar menjadi berantakan.

## Target
Mahasiswa, anak kos, dan penghuni kontrakan.

## Solusi
Membangun aplikasi mobile yang membantu pengguna membuat jadwal kebersihan, membagi tugas dengan teman sekamar, serta memberikan pengingat agar setiap tugas dilakukan sesuai jadwal.

## Produk
**RuangKos**

## Core Fitur

| Fitur | Fungsi |
| :--- | :--- |
| **Autentikasi & Akun** | Masuk (Login) & Daftar (Register) dengan peran Ketua Kos / Penghuni. |
| **Jadwal Piket** | Membuat jadwal kebersihan harian atau mingguan. |
| **Checklist Tugas** | Menandai tugas yang sudah selesai dikerjakan. |
| **Pengingat Otomatis** | Notifikasi saat jadwal kebersihan tiba. |
| **Pembagian Tugas** | Menentukan siapa yang bertugas setiap hari & acak rotasi mingguan. |
| **Riwayat Kebersihan** | Melihat daftar tugas yang sudah selesai dan papan peringkat rajin piket. |

## Arsitektur Autentikasi JWT (JSON Web Token) & Penyimpanan Data

### 1. Implementasi JWT Token (RFC 7519 Standard)
- **Struktur Token:** `Header.Payload.Signature`
  - **Header:** `{"alg":"HS256","typ":"JWT"}`
  - **Payload Claims:** `sub` (User ID), `email`, `name`, `role`, `roomNumber`, `kosName`, `iat` (Issued At), `exp` (Expiration 7 hari), `iss`, `aud`.
  - **Signature:** Kriptografi HMAC-SHA256 dengan kunci rahasia aplikasi.
- **Penyimpanan:** Disimpan secara aman di **Expo SecureStore** (`ruangkos_auth_token_v1`) yang terenkripsi tingkat perangkat keras (iOS Keychain / Android Keystore).

### 2. Alur Akses Endpoint dengan Bearer Token
1. **Saat Login (`POST /api/v1/auth/login`):**
   - Aplikasi memverifikasi kredensial pengguna, menerbitkan JWT token yang ditandatangani, dan menyimpannya ke `SecureStorage`.
2. **Saat Akses Menu Utama (`GET /api/v1/dashboard/overview` & `GET /api/v1/tasks`):**
   - Setiap request ke endpoint menu utama menyertakan header:
     ```http
     Authorization: Bearer <jwt_token>
     ```
   - Server memvalidasi signature & masa aktif token. Jika valid, data dikembalikan (HTTP 200). Jika token tidak disertakan atau palsu, akses ditolak (HTTP 401 Unauthorized).
3. **Saat Logout (`POST /api/v1/auth/logout`):**
   - Aplikasi mengirimkan token aktif melalui header `Authorization: Bearer <token>` untuk mencabut sesi di server.
   - Token langsung **dihapus/direfresh** dari penyimpanan lokal (`SecureStorage` & `AsyncStorage`), mengembalikan status aplikasi ke unauthenticated.

### 3. Fitur Inspeksi & Uji Live (Modal Profil)
- Klik tombol avatar pengguna di pojok kanan atas Header:
  - Tab **"JWT & API"**: Melihat string token, payload claims yang didekodekan, masa berlaku, tombol uji endpoint secara interaktif, serta log rekaman network HTTP real-time.
  - Tab **"Storage"**: Audit langsung transparansi data di Expo SecureStore vs AsyncStorage.

## Modul Praktik Pemrograman Mobile

### Week 7 – Connect to Sensor & Shake Interaction (expo-sensors)
- **Akses Sensor:** Menggunakan `Accelerometer` dari library `expo-sensors` (`100ms` update interval).
- **Console & Live UI:** Menampilkan nilai real-time koordinat sumbu $X, Y, Z$ (m/s²) di konsol (`console.log`) dan visualizer bar di UI.
- **Deteksi Gerakan (Threshold):** Menghitung magnitudo $\sqrt{x^2 + y^2 + z^2} > 1.78\text{G}$.
- **Feedback Getaran:** Memanggil `Vibration.vibrate(500)` saat ponsel digoyang.
- **Interaksi Unik Kos:** *"Kocok HP untuk Mengundi Giliran Piket Kos"* secara acak di antara penghuni kos.
- **Akses Pengujian:** Klik tombol chip berikon **"W7"** di pojok kanan atas Header.

### Week 8 – Todo List Async REST API (jsonplaceholder.typicode.com)
- **01. Tampilkan Data API:** Memuat 10 data tugas awal via `fetch()` & `async/await` di `useEffect()` (`GET /todos?_limit=10`).
- **02. Loading Indicator:** Menampilkan `<ActivityIndicator size="large" />` saat request API berlangsung.
- **03. Menambahkan Todo:** Form input tugas baru dan mengirim data via metode **`POST /todos`** (HTTP 201 Created).
- **04. Ubah Status Tugas:** Toggle checkbox dinamis via **`PATCH /todos/:id`** (`{ completed: !status }`).
- **05. Error Handling:** Blok `try...catch` lengkap dengan umpan balik `Alert.alert()` dan penanganan jaringan offline.
- **06. Refresh Data:** Tombol reload API (🔄) serta pull-to-refresh (`RefreshControl`) untuk re-fetch data dari server.
- **Operasi Tambahan:** Tombol hapus tugas via **`DELETE /todos/:id`**.
- **Akses Pengujian:** Buka tab **Checklist** di navigasi bawah (mode `REST API Todo (Week 8)`).

### Location Intelligence – GPS, Maps SDK, Reverse Geocoding & Geofencing
- **Task 01 (Implement GPS Location):** Mengakses `expo-location`, meminta izin foreground (`requestForegroundPermissionsAsync`), mengambil koordinat (`getCurrentPositionAsync` & `watchPositionAsync`), serta menampilkan `Latitude`, `Longitude`, dan `Accuracy` (`± m`).
- **Task 02 (Display Location on Map):** Menampilkan posisi pengguna & titik kos pada peta interaktif (`react-native-maps`), memusatkan kamera (`animateToRegion`), marker pengguna & marker kos, serta kontrol zoom dan recenter.
- **Task 03A (Reverse Geocoding):** Mengubah koordinat GPS menjadi alamat terbaca (`reverseGeocodeAsync` dengan fallback OpenStreetMap Nominatim) di kartu **Alamat Saat Ini**.
- **Task 03B (Geofencing Area Kos):** Zona radius kos (`Circle` pada peta) dengan deteksi event `ENTER` / `EXIT` dan notifikasi pengingat tugas piket kos otomatis + fitur simulasi masuk/keluar area.
- **Akses Pengujian:** Buka tab **Lokasi** di navigasi bawah atau tombol cepat **Lokasi Kos** di Beranda.

## Akun Demo Siap Pakai (1-Klik):
- **Ketua Kos:** `erling@ruangkos.id` / `password123` (Erling Rascals)
- **Penghuni 1:** `rex@ruangkos.id` / `password123` (Rex)
- **Penghuni 2:** `fiona@ruangkos.id` / `password123` (Fiona)
- Atau daftar akun baru lewat tombol **"Daftar Penghuni Baru"**.
