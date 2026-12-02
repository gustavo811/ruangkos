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
| **Sensor API (Akselerometer)** | Pembacaan real-time sumbu X, Y, Z, visualisasi waterpas 2D, deteksi gerakan/goyangan, dan notifikasi getaran haptik. |
| **Autentikasi & Akun** | Masuk (Login) & Daftar (Register) dengan peran Ketua Kos / Penghuni. |
| **Jadwal Piket** | Membuat jadwal kebersihan harian atau mingguan. |
| **Checklist Tugas** | Menandai tugas yang sudah selesai dikerjakan. |
| **Pengingat Otomatis** | Notifikasi saat jadwal kebersihan tiba. |
| **Pembagian Tugas** | Menentukan siapa yang bertugas setiap hari & acak rotasi mingguan. |
| **Riwayat Kebersihan** | Melihat daftar tugas yang sudah selesai dan papan peringkat rajin piket. |

## State Management & App Lifecycle (Sprint 10)

Aplikasi mengimplementasikan pengelolaan state lintas halaman, persistensi, dan respons App Lifecycle:
1. **Global State (`AuthContext` & `AppContext`)** — Data profil pengguna (`name`, `roomNumber`, `kosName`, `role`) dan preferensi tema (`light` / `dark`) dibagikan dari sumber tunggal ke Home, Profile, Settings, dan Header.
2. **Persistence & Hydration (`AsyncStorage`)** — Profil pengguna, preferensi tema, tugas piket, dan snapshot lifecycle disimpan ke `AsyncStorage` serta dipulihkan otomatis (*rehydration*) saat aplikasi dimulai ulang.
3. **App Lifecycle (`AppState`)** — `LifecycleContext` berlangganan event `AppState.addEventListener('change', ...)` untuk mendeteksi transisi `active`, `inactive`, dan `background`, menyimpan snapshot state saat ke background, memverifikasi konsistensi saat kembali ke foreground, serta membersihkan listener dengan `subscription.remove()`.

## Location-Based Features (`expo-location` & `react-native-maps`)

Aplikasi dilengkapi modul pelacakan lokasi & geofencing:
1. **Mengakses GPS** — Permintaan izin lokasi foreground (`Location.requestForegroundPermissionsAsync`) & cek layanan GPS (`hasServicesEnabledAsync`).
2. **Membaca Koordinat** — Pembacaan latitude, longitude, akurasi, dan timestamp via `getCurrentPositionAsync` dan `watchPositionAsync`.
3. **Menampilkan Peta** — Peta interaktif native (`react-native-maps`) dengan kontrol zoom `+`/`-` dan recenter, serta fallback interaktif pada Web.
4. **Menampilkan Marker** — Marker lokasi pengguna, pin pusat zona kos/kampus, dan lingkaran batas geofence.
5. **Reverse Geocoding** — Konversi koordinat menjadi alamat jalan & kota terbaca (`Location.reverseGeocodeAsync` + Nominatim fallback).
6. **Menguji Geofencing** — Perhitungan jarak Haversine, deteksi transisi masuk/keluar area radius (100–300m), tombol simulasi masuk/keluar area, dan notifikasi otomatis.
7. **Optimasi Baterai** — Pemilihan `Location.Accuracy` (`Low`, `Balanced`, `High`), throttling `distanceInterval` & `timeInterval`, caching reverse geocode > 30m, dan cleanup `subscription.remove()`.

## Push Notification Integration (`expo-notifications`)

Aplikasi dilengkapi integrasi Push Notification 7 langkah end-to-end:
1. **Jalankan Aplikasi** — Konfigurasi `Notifications.setNotificationHandler` & Android Notification Channel saat startup.
2. **Minta Permission** — Meminta izin notifikasi OS (`Notifications.requestPermissionsAsync`) dengan antarmuka Tolak / Izinkan.
3. **Registrasi Perangkat** — Mendaftarkan metadata perangkat (`expo-device`) ke endpoint `POST /api/v1/notifications/register-device`.
4. **Dapatkan Push Token** — Mengambil `ExponentPushToken[...]` melalui `Notifications.getExpoPushTokenAsync`.
5. **Kirim Notifikasi** — Mengirim notifikasi melalui server/provider (`POST /api/v1/notifications/send` -> Expo Push API `https://exp.host/--/api/v2/push/send` / local trigger).
6. **Terima Notifikasi** — Listener foreground (`addNotificationReceivedListener`), inbox notifikasi, dan banner in-app interaktif.
7. **Tekan & Buka Halaman** — Listener respons (`addNotificationResponseReceivedListener` & `useLastNotificationResponse`) menavigasi langsung ke halaman tujuan **Detail Pengumuman** (`/announcement/[id]`).

## Sensor API & Akselerometer 3-Axis (`expo-sensors`)

Aplikasi dilengkapi dengan modul sensor akselerometer real-time yang membaca perubahan posisi dan gerakan perangkat:
1. **Nilai Sumbu X, Y, Z Real-Time:**
   - **Sumbu X (Lateral):** Mengukur kemiringan horizontal ke kiri/kanan.
   - **Sumbu Y (Longitudinal):** Mengukur kemiringan vertikal ke atas/bawah.
   - **Sumbu Z (Gravitasi):** Mengukur arah gravitasi bumi (~1.0g saat menghadap ke atas).
   - **G-Force Magnitude:** $G = \sqrt{x^2 + y^2 + z^2}$.
2. **Deteksi Gerakan (Motion Detection):**
   - Mendeteksi status perangkat: `Diam / Stabil`, `Gerakan Ringan`, `Gerakan Kuat`, `Miring Kiri`, `Miring Kanan`, `Menghadap Atas`, `Menghadap Bawah`, dan `Goyangan Terdeteksi!`.
   - Menghitung laju perubahan $\Delta = |dx| + |dy| + |dz|$ dan lonjakan magnitudo dengan ambang batas (threshold) sensitivitas yang dapat diatur (Tinggi, Sedang, Rendah).
3. **Notifikasi Getaran (Vibration & Haptics):**
   - Saat goyangan terdeteksi, motor perangkat bergetar menggunakan `Vibration` & `expo-haptics`.
   - Ditampilkan pula banner notifikasi getaran berkedip (*pulsing alert*) dan in-app notification banner di UI.
4. **Integrasi Fitur RuangKos ("Shake Action"):**
   - Opsi menggoyang perangkat untuk otomatis mengacak rotasi jadwal piket mingguan (*Shake to Rotate*).
   - Opsi memicu pengingat kebersihan kos saat perangkat digoyang.
5. **Mode Simulasi Universal:**
   - Tersedia tombol uji cepat ("Simulasi Goyangan Kuat", "Miring Kiri", "Miring Kanan") agar fitur dapat diuji baik pada perangkat fisik (Expo Go) maupun pada browser/web preview.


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

## Akun Demo Siap Pakai (1-Klik):
- **Ketua Kos:** `erling@ruangkos.id` / `password123` (Erling Rascals)
- **Penghuni 1:** `rex@ruangkos.id` / `password123` (Rex)
- **Penghuni 2:** `fiona@ruangkos.id` / `password123` (Fiona)
- Atau daftar akun baru lewat tombol **"Daftar Penghuni Baru"**.
