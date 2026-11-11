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

export type ApiUiState = 'loading' | 'success' | 'error' | 'empty' | 'offline';

export interface ApiErrorDetail {
  message: string;
  statusCode?: number;
  isTimeout?: boolean;
  isOffline?: boolean;
  technicalDetails?: string;
}
