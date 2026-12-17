export type TaskCategory = 
  | 'kamar_mandi' 
  | 'dapur' 
  | 'ruang_tamu' 
  | 'sampah' 
  | 'halaman' 
  | 'lainnya';

export type TaskPriority = 'Tinggi' | 'Sedang' | 'Rendah';

export type DayOfWeek = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | 'Setiap Hari';

export interface Roommate {
  id: string;
  name: string;
  role: 'Ketua Kos' | 'Penghuni';
  avatarColor: string;
  phone?: string;
  score: number;
  tasksCompletedCount: number;
}

export interface Task {
  id: string;
  title: string;
  category: TaskCategory;
  assignedRoommateId: string;
  assignedDay: DayOfWeek;
  time: string; // HH:mm
  priority: TaskPriority;
  isCompleted: boolean;
  completedAt?: string;
  completedBy?: string;
  notes?: string;
}

export interface HistoryItem {
  id: string;
  taskId: string;
  taskTitle: string;
  category: TaskCategory;
  completedByRoommateName: string;
  completedAt: string;
  pointsEarned: number;
}

export interface AppSettings {
  reminderEnabled: boolean;
  reminderTime: string; // e.g. "07:00"
  soundEnabled: boolean;
  hapticEnabled: boolean;
  autoRotateWeekly: boolean;
  kosName: string;
  roomNumber: string;
  themeMode?: 'light' | 'dark';
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'Ketua Kos' | 'Penghuni';
  roomNumber: string;
  kosName: string;
  avatarColor: string;
  phone?: string;
  createdAt: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterCredentials {
  name: string;
  email: string;
  password: string;
  role: 'Ketua Kos' | 'Penghuni';
  roomNumber: string;
  kosName: string;
  phone?: string;
}

export interface StorageAuditItem {
  key: string;
  storageType: 'Expo SecureStore' | 'AsyncStorage';
  isEncrypted: boolean;
  description: string;
  exists: boolean;
  preview: string;
}

export interface JwtHeader {
  alg: string;
  typ: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: 'Ketua Kos' | 'Penghuni';
  roomNumber: string;
  kosName: string;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

export interface ApiLogItem {
  id: string;
  timestamp: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  endpoint: string;
  authHeaderSent: boolean;
  tokenSnippet?: string;
  statusCode: number;
  statusText: string;
  details: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  token?: string;
  statusCode: number;
}

<<<<<<< HEAD
export type ApiUiState = 'loading' | 'success' | 'error' | 'empty' | 'offline';

export interface ApiErrorDetail {
  message: string;
  statusCode?: number;
  isTimeout?: boolean;
  isOffline?: boolean;
  technicalDetails?: string;
=======
export type NotificationPermissionState = 'undetermined' | 'granted' | 'denied';

export type NotificationCategory =
  | 'pengumuman'
  | 'jadwal_piket'
  | 'rotasi'
  | 'kebersihan';

export interface RegisteredDevice {
  deviceId: string;
  deviceName: string;
  platform: string;
  osVersion: string;
  isPhysicalDevice: boolean;
  pushToken: string;
  tokenType: 'expo' | 'preview';
  registeredAt: string;
  userId: string;
  kosName: string;
}

export interface PushNotificationRecord {
  id: string;
  title: string;
  subtitle?: string;
  body: string;
  category: NotificationCategory;
  sender: string;
  targetRoute: string;
  data: Record<string, unknown>;
  deliveryChannel: 'expo_push_api' | 'local_notification' | 'in_app_preview';
  ticketId?: string;
  ticketStatus?: 'ok' | 'error' | 'simulated';
  receivedAt: string;
  isRead: boolean;
  tappedAt?: string;
}

export interface ActiveInAppNotification {
  id?: string;
  title: string;
  message: string;
  visible: boolean;
  targetRoute?: string;
  category?: NotificationCategory;
}

export type LocationPermissionState = 'undetermined' | 'granted' | 'denied';

export type PowerMode = 'battery_saver' | 'balanced' | 'high_accuracy';

export interface GeoCoordinate {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  altitude?: number | null;
  speed?: number | null;
  timestamp: number;
}

export interface GeocodedAddress {
  formattedAddress: string;
  street?: string;
  district?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  source: 'expo_native' | 'nominatim_web' | 'cached_fallback';
}

export interface GeofenceZone {
  id: string;
  name: string;
  label: string;
  latitude: number;
  longitude: number;
  radius: number;
  addressHint: string;
}

export interface GeofenceEvent {
  id: string;
  zoneId: string;
  zoneName: string;
  type: 'ENTER' | 'EXIT';
  distanceMeters: number;
  timestamp: string;
  source: 'gps_live' | 'simulation';
}

export type LifecycleStateLabel = 'active' | 'inactive' | 'background' | 'unknown' | 'extension';

export interface LifecycleLogItem {
  id: string;
  fromState: string;
  toState: string;
  timestamp: string;
  note: string;
  source: 'os_event' | 'simulation' | 'system';
>>>>>>> 87d693980c60e8dee832e73a73c8c07fdcd37f79
}
