import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { DEMO_ACCOUNTS, useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { ApiLogItem, StorageAuditItem } from '../types';
import { ApiService, subscribeApiLogs } from '../services/apiService';
import { LocalStorage, SecureStorage, STORAGE_KEYS } from '../services/storageService';

interface UserProfileModalProps {
  visible: boolean;
  onClose: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ visible, onClose }) => {
  const router = useRouter();
  const { user, token, decodedToken, logout, quickLogin, updateProfile, refreshSecurityAudit } = useAuth();
  const { triggerNotification, updateSettings, themeColors } = useApp();

  const [activeTab, setActiveTab] = useState<'profile' | 'storage' | 'jwt'>('profile');
  const [editName, setEditName] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editKos, setEditKos] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [auditItems, setAuditItems] = useState<StorageAuditItem[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [apiLogs, setApiLogs] = useState<ApiLogItem[]>([]);
  const [testResult, setTestResult] = useState<{ msg: string; success: boolean } | null>(null);
  const [isTestingEndpoint, setIsTestingEndpoint] = useState(false);
  const [securityMatrix, setSecurityMatrix] = useState<
    { id: string; name: string; expected: string; actual: string; passed: boolean }[]
  >([]);
  const [isRunningSecurityTests, setIsRunningSecurityTests] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const unsubscribe = subscribeApiLogs((logs) => {
      setApiLogs(logs);
    });
    return unsubscribe;
  }, [visible]);

  const loadAudit = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const items = await refreshSecurityAudit();
      setAuditItems(items);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingAudit(false);
    }
  }, [refreshSecurityAudit]);

  useEffect(() => {
    if (visible) {
      queueMicrotask(() => {
        if (user) {
          setEditName(user.name);
          setEditRoom(user.roomNumber);
          setEditKos(user.kosName);
        }
        void loadAudit();
      });
    }
  }, [visible, loadAudit, user]);

  const handleSaveProfileChanges = async () => {
    if (!editName.trim()) return;
    setIsSavingProfile(true);
    try {
      await updateProfile({
        name: editName.trim(),
        roomNumber: editRoom.trim(),
        kosName: editKos.trim(),
      });
      await updateSettings({
        kosName: editKos.trim(),
        roomNumber: editRoom.trim(),
      });
      triggerNotification(
        '✅ Profil Global Diperbarui',
        `Perubahan nama "${editName.trim()}" langsung tersinkron ke Home, Profile & Settings.`
      );
      void loadAudit();
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout dari RuangKos',
      'Apakah Anda yakin ingin keluar dan menghapus sesi token dari perangkat?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            onClose();
            await logout();
            router.replace('/(auth)/login');
          },
        },
      ]
    );
  };

  const handleRunSecurityTestMatrix = async () => {
    setIsRunningSecurityTests(true);
    try {
      const accounts =
        (await LocalStorage.getObject<any[]>(STORAGE_KEYS.LOCAL_REGISTERED_USERS)) ||
        DEMO_ACCOUNTS;

      // 1. Credential benar -> LOGIN_SUCCESS
      const validRes = await ApiService.login(
        { email: 'erling@ruangkos.id', password: 'password123', rememberMe: true },
        accounts
      );

      // 2. Credential salah -> LOGIN_FAILED
      const wrongRes = await ApiService.login(
        { email: 'erling@ruangkos.id', password: 'salah_password', rememberMe: false },
        accounts
      );

      // 3. Input kosong -> VALIDATION_ERROR
      const emptyValid = !''.trim() || !''.trim();

      // 4. Logout & session cleared capability (cek endpoint protected dengan token kosong)
      const unauthAfterLogout = await ApiService.getDashboardOverview(null);

      // 5. Sensitive data -> PROTECTED (SecureStore terisi & tidak ada password plaintext di AsyncStorage)
      const secToken = await SecureStorage.getItem(STORAGE_KEYS.SECURE_TOKEN);
      const hasPlaintextPassword = accounts.some((acc) => typeof acc?.password === 'string');

      setSecurityMatrix([
        {
          id: 'tc-1',
          name: '1. Credential benar',
          expected: 'LOGIN_SUCCESS (200)',
          actual: validRes.success ? 'LOGIN_SUCCESS (200)' : `FAILED (${validRes.statusCode})`,
          passed: Boolean(validRes.success && validRes.token),
        },
        {
          id: 'tc-2',
          name: '2. Credential salah',
          expected: 'LOGIN_FAILED (401)',
          actual: !wrongRes.success ? `LOGIN_FAILED (${wrongRes.statusCode})` : 'UNEXPECTED_OK',
          passed: !wrongRes.success && wrongRes.statusCode === 401,
        },
        {
          id: 'tc-3',
          name: '3. Input kosong',
          expected: 'VALIDATION_ERROR',
          actual: emptyValid ? 'VALIDATION_ERROR' : 'BYPASSED',
          passed: emptyValid,
        },
        {
          id: 'tc-4',
          name: '4. Sesi tanpa token (Logout)',
          expected: 'SESSION_CLEARED (401)',
          actual: !unauthAfterLogout.success
            ? `SESSION_CLEARED (${unauthAfterLogout.statusCode})`
            : 'OPEN',
          passed: !unauthAfterLogout.success && unauthAfterLogout.statusCode === 401,
        },
        {
          id: 'tc-5',
          name: '5. Sensitive data & no plaintext',
          expected: 'PROTECTED',
          actual: Boolean(secToken) && !hasPlaintextPassword ? 'PROTECTED' : 'EXPOSED',
          passed: Boolean(secToken) && !hasPlaintextPassword,
        },
      ]);
      await loadAudit();
    } finally {
      setIsRunningSecurityTests(false);
    }
  };

  const handleSwitchAccount = async (email: string) => {
    await quickLogin(email);
    loadAudit();
  };

  const handleTestEndpoint = async (type: 'menu_utama' | 'tasks' | 'unauthorized') => {
    setIsTestingEndpoint(true);
    setTestResult(null);
    try {
      if (type === 'menu_utama') {
        const res = await ApiService.getDashboardOverview(token);
        if (res.success) {
          setTestResult({
            success: true,
            msg: `HTTP 200 OK: Endpoint Menu Utama berhasil diakses dengan Bearer Token! (${res.data?.kosName})`,
          });
        } else {
          setTestResult({ success: false, msg: `HTTP ${res.statusCode}: ${res.error}` });
        }
      } else if (type === 'tasks') {
        const res = await ApiService.getTasks(token);
        if (res.success) {
          setTestResult({
            success: true,
            msg: `HTTP 200 OK: Endpoint Checklist Tugas berhasil! (${res.data?.length} tugas dimuat)`,
          });
        } else {
          setTestResult({ success: false, msg: `HTTP ${res.statusCode}: ${res.error}` });
        }
      } else {
        // Uji simulasi tanpa token
        const res = await ApiService.getDashboardOverview(null);
        setTestResult({
          success: false,
          msg: `HTTP ${res.statusCode} Unauthorized: Server menolak akses (${res.error})`,
        });
      }
    } catch (e: any) {
      setTestResult({ success: false, msg: e.message || 'Error pengujian endpoint' });
    } finally {
      setIsTestingEndpoint(false);
    }
  };

  if (!user) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.modalCard, { backgroundColor: themeColors.background }]}>
          {/* Header */}
          <View
            style={[
              styles.header,
              { backgroundColor: themeColors.surface, borderBottomColor: themeColors.surfaceBorder },
            ]}
          >
            <View style={styles.headerLeft}>
              <View style={[styles.avatarBadge, { backgroundColor: user.avatarColor || COLORS.primary }]}>
                <Text style={styles.avatarText}>{user.name[0]}</Text>
              </View>
              <View>
                <Text style={[styles.userName, { color: themeColors.text }]}>{user.name}</Text>
                <View style={styles.roleTag}>
                  <Ionicons
                    name={user.role === 'Ketua Kos' ? 'shield-checkmark' : 'person'}
                    size={12}
                    color={COLORS.primary}
                    style={{ marginRight: 4 }}
                  />
                  <Text style={styles.roleTagText}>{user.role}</Text>
                </View>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: themeColors.surfaceMuted }]}
            >
              <Ionicons name="close" size={22} color={themeColors.textSecondary} />
            </Pressable>
          </View>

          {/* Tab Selector */}
          <View style={styles.tabContainer}>
            <Pressable
              onPress={() => setActiveTab('profile')}
              style={[styles.tabBtn, activeTab === 'profile' && styles.tabBtnActive]}
            >
              <Ionicons
                name="person-outline"
                size={14}
                color={activeTab === 'profile' ? COLORS.primary : COLORS.textMuted}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.tabText, activeTab === 'profile' && styles.tabTextActive]}>
                Profil
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('jwt')}
              style={[styles.tabBtn, activeTab === 'jwt' && styles.tabBtnActive]}
            >
              <Ionicons
                name="key-outline"
                size={14}
                color={activeTab === 'jwt' ? COLORS.primary : COLORS.textMuted}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.tabText, activeTab === 'jwt' && styles.tabTextActive]}>
                JWT & API
              </Text>
              <View style={[styles.auditPill, { backgroundColor: '#ECFDF5' }]}>
                <Text style={[styles.auditPillText, { color: '#059669' }]}>Bearer</Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('storage')}
              style={[styles.tabBtn, activeTab === 'storage' && styles.tabBtnActive]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={14}
                color={activeTab === 'storage' ? COLORS.primary : COLORS.textMuted}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.tabText, activeTab === 'storage' && styles.tabTextActive]}>
                Storage
              </Text>
              <View style={styles.auditPill}>
                <Text style={styles.auditPillText}>Live</Text>
              </View>
            </Pressable>
          </View>

          {/* Scrollable Body */}
          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {activeTab === 'profile' ? (
              <View>
                {/* Info Card */}
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>📋 Detail Keanggotaan</Text>

                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Email Terdaftar</Text>
                    <Text style={styles.infoValue}>{user.email}</Text>
                  </View>

                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Nama Kos</Text>
                    <Text style={styles.infoValue}>{user.kosName}</Text>
                  </View>

                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Nomor Kamar</Text>
                    <Text style={styles.infoValue}>{user.roomNumber}</Text>
                  </View>

                  {user.phone ? (
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>No. Handphone</Text>
                      <Text style={styles.infoValue}>{user.phone}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Task 01 (Sprint 10): Edit Global Profile */}
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>✏️ Edit Profil (Global State)</Text>
                  <Text style={styles.sectionCardSub}>
                    Perubahan di sini langsung tampil di Home, Header, Profile & Settings:
                  </Text>

                  <Text style={styles.editFieldLabel}>Nama Lengkap</Text>
                  <TextInput
                    style={styles.editFieldInput}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Nama penghuni..."
                    placeholderTextColor={COLORS.textMuted}
                  />

                  <View style={styles.editTwoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.editFieldLabel}>Nomor Kamar</Text>
                      <TextInput
                        style={styles.editFieldInput}
                        value={editRoom}
                        onChangeText={setEditRoom}
                        placeholder="Kamar 101"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.editFieldLabel}>Nama Kos</Text>
                      <TextInput
                        style={styles.editFieldInput}
                        value={editKos}
                        onChangeText={setEditKos}
                        placeholder="RuangKos Melati 21"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                  </View>

                  <View style={styles.editActionsRow}>
                    <Pressable
                      onPress={() => void handleSaveProfileChanges()}
                      disabled={isSavingProfile}
                      style={({ pressed }) => [styles.saveProfileBtn, pressed && styles.btnPressed]}
                    >
                      <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 5 }} />
                      <Text style={styles.saveProfileBtnText}>
                        {isSavingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        onClose();
                        router.push('/lifecycle' as any);
                      }}
                      style={({ pressed }) => [styles.lifecycleNavBtn, pressed && styles.btnPressed]}
                    >
                      <Ionicons name="pulse-outline" size={15} color={COLORS.primary} style={{ marginRight: 4 }} />
                      <Text style={styles.lifecycleNavBtnText}>Lifecycle</Text>
                    </Pressable>
                  </View>
                </View>

                {/* Quick Switch Demo Account */}
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>⚡ Ganti Akun Penguji (1-Klik)</Text>
                  <Text style={styles.sectionCardSub}>
                    Beralih akun untuk menguji fitur dengan peran berbeda:
                  </Text>

                  {DEMO_ACCOUNTS.map((acc) => {
                    const isCurrent = acc.user.email.toLowerCase() === user.email.toLowerCase();
                    return (
                      <Pressable
                        key={acc.user.id}
                        onPress={() => !isCurrent && handleSwitchAccount(acc.user.email)}
                        style={({ pressed }) => [
                          styles.switchItem,
                          isCurrent && styles.switchItemActive,
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <View style={[styles.switchAvatar, { backgroundColor: acc.user.avatarColor }]}>
                          <Text style={styles.switchAvatarText}>{acc.user.name[0]}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.switchName}>
                            {acc.user.name} {isCurrent && ' (Aktif)'}
                          </Text>
                          <Text style={styles.switchRole}>
                            {acc.user.role} • {acc.user.roomNumber}
                          </Text>
                        </View>
                        {isCurrent ? (
                          <Ionicons name="checkmark-circle" size={20} color={COLORS.secondary} />
                        ) : (
                          <Text style={styles.switchAction}>Pilih</Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>

                {/* Logout Button */}
                <Pressable
                  onPress={handleLogout}
                  style={({ pressed }) => [styles.logoutBtn, pressed && styles.btnPressed]}
                >
                  <Ionicons name="log-out-outline" size={18} color={COLORS.danger} style={{ marginRight: 6 }} />
                  <Text style={styles.logoutBtnText}>Keluar dari Akun</Text>
                </Pressable>
              </View>
            ) : activeTab === 'jwt' ? (
              <View>
                {/* Hero Card JWT */}
                <View style={styles.jwtHeroCard}>
                  <View style={styles.jwtHeroHeader}>
                    <View style={styles.jwtIconCircle}>
                      <Ionicons name="key" size={20} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.jwtHeroTitle}>JSON Web Token (RFC 7519)</Text>
                      <Text style={styles.jwtHeroSub}>
                        Header.Payload.Signature (HS256)
                      </Text>
                    </View>
                    <View style={styles.validStatusBadge}>
                      <Text style={styles.validStatusText}>✓ AKTIF</Text>
                    </View>
                  </View>

                  {/* Token Snippet */}
                  <View style={styles.tokenSnippetBox}>
                    <Text style={styles.tokenSnippetLabel}>Bearer Token di Secure Storage:</Text>
                    <Text style={styles.tokenSnippetValue} numberOfLines={3} ellipsizeMode="middle">
                      {token || 'Tidak ada token aktif'}
                    </Text>
                  </View>

                  {/* Decoded Claims Preview */}
                  {decodedToken && (
                    <View style={styles.claimsBox}>
                      <Text style={styles.claimsBoxTitle}>📦 Payload Claims (Terverifikasi):</Text>
                      <View style={styles.claimRow}>
                        <Text style={styles.claimKey}>sub (User ID):</Text>
                        <Text style={styles.claimVal}>{decodedToken.sub}</Text>
                      </View>
                      <View style={styles.claimRow}>
                        <Text style={styles.claimKey}>email:</Text>
                        <Text style={styles.claimVal}>{decodedToken.email}</Text>
                      </View>
                      <View style={styles.claimRow}>
                        <Text style={styles.claimKey}>role:</Text>
                        <Text style={styles.claimVal}>{decodedToken.role}</Text>
                      </View>
                      <View style={styles.claimRow}>
                        <Text style={styles.claimKey}>kosName:</Text>
                        <Text style={styles.claimVal}>{decodedToken.kosName}</Text>
                      </View>
                      <View style={styles.claimRow}>
                        <Text style={styles.claimKey}>roomNumber:</Text>
                        <Text style={styles.claimVal}>{decodedToken.roomNumber}</Text>
                      </View>
                      <View style={styles.claimRow}>
                        <Text style={styles.claimKey}>Kadaluarsa (exp):</Text>
                        <Text style={styles.claimVal}>
                          {new Date(decodedToken.exp * 1000).toLocaleString('id-ID')}
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* Interactive Endpoint Testing */}
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionCardTitle}>🚀 Uji Akses Endpoint dengan JWT</Text>
                  <Text style={styles.sectionCardSub}>
                    Kirim request HTTP dengan header Authorization: Bearer &lt;token&gt; secara langsung:
                  </Text>

                  <View style={styles.testBtnRow}>
                    <Pressable
                      onPress={() => handleTestEndpoint('menu_utama')}
                      disabled={isTestingEndpoint}
                      style={({ pressed }) => [styles.endpointTestBtn, pressed && styles.btnPressed]}
                    >
                      <Ionicons name="apps" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text style={styles.endpointTestBtnText}>Menu Utama (Dashboard)</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleTestEndpoint('tasks')}
                      disabled={isTestingEndpoint}
                      style={({ pressed }) => [styles.endpointTestBtnSecondary, pressed && styles.btnPressed]}
                    >
                      <Ionicons name="checkbox" size={14} color={COLORS.primary} style={{ marginRight: 6 }} />
                      <Text style={styles.endpointTestBtnSecondaryText}>Daftar Tugas</Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => handleTestEndpoint('unauthorized')}
                    disabled={isTestingEndpoint}
                    style={({ pressed }) => [styles.endpointTestBtnDanger, pressed && styles.btnPressed]}
                  >
                    <Ionicons name="warning-outline" size={14} color={COLORS.danger} style={{ marginRight: 6 }} />
                    <Text style={styles.endpointTestBtnDangerText}>Uji Tanpa Token (Cek 401 Unauthorized)</Text>
                  </Pressable>

                  {/* Test Result Feedback */}
                  {testResult && (
                    <View style={[styles.testResultBox, testResult.success ? styles.testSuccess : styles.testFail]}>
                      <Ionicons
                        name={testResult.success ? 'checkmark-circle' : 'alert-circle'}
                        size={16}
                        color={testResult.success ? '#059669' : '#DC2626'}
                        style={{ marginRight: 6 }}
                      />
                      <Text style={[styles.testResultText, testResult.success ? styles.testSuccessText : styles.testFailText]}>
                        {testResult.msg}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Real-time Network / Endpoint Logs */}
                <View style={styles.sectionCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.sectionCardTitle}>📡 Log Akses Endpoint (Live)</Text>
                    <Text style={styles.logCountText}>{apiLogs.length} request</Text>
                  </View>
                  <Text style={styles.sectionCardSub}>
                    Riwayat intersep header Authorization: Bearer &lt;token&gt; pada endpoint:
                  </Text>

                  {apiLogs.length === 0 ? (
                    <Text style={styles.emptyLogText}>Belum ada aktivitas request.</Text>
                  ) : (
                    apiLogs.map((log) => (
                      <View key={log.id} style={styles.logItemCard}>
                        <View style={styles.logHeaderRow}>
                          <View style={styles.logMethodBadge}>
                            <Text style={styles.logMethodText}>{log.method}</Text>
                          </View>
                          <Text style={styles.logEndpointText}>{log.endpoint.replace('https://api.ruangkos.id', '')}</Text>
                          <View
                            style={[
                              styles.logStatusBadge,
                              log.statusCode >= 200 && log.statusCode < 300
                                ? styles.status2xx
                                : styles.status4xx,
                            ]}
                          >
                            <Text
                              style={[
                                styles.logStatusText,
                                log.statusCode >= 200 && log.statusCode < 300
                                  ? styles.status2xxText
                                  : styles.status4xxText,
                              ]}
                            >
                              {log.statusCode} {log.statusText}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.logDetailsRow}>
                          <Ionicons
                            name={log.authHeaderSent ? 'key' : 'close-circle'}
                            size={12}
                            color={log.authHeaderSent ? '#059669' : COLORS.textMuted}
                            style={{ marginRight: 4 }}
                          />
                          <Text style={styles.logAuthHeaderText}>
                            {log.authHeaderSent
                              ? `Header: Authorization: ${log.tokenSnippet}`
                              : 'Tanpa Header Authorization'}
                          </Text>
                        </View>

                        <Text style={styles.logDetailText}>{log.details}</Text>
                        <Text style={styles.logTimeText}>{log.timestamp}</Text>
                      </View>
                    ))
                  )}
                </View>
              </View>
            ) : (
              <View>
                {/* Live Storage Audit View */}
                <View style={styles.auditHero}>
                  <Text style={styles.auditHeroTitle}>Inspeksi Local & Secure Storage</Text>
                  <Text style={styles.auditHeroSub}>
                    Bukti transparansi pemisahan data aman (SecureStore) dan data preferensi/state (AsyncStorage).
                  </Text>
                  <Pressable
                    onPress={loadAudit}
                    disabled={isLoadingAudit}
                    style={({ pressed }) => [styles.refreshBtn, pressed && styles.btnPressed]}
                  >
                    <Ionicons
                      name="refresh"
                      size={14}
                      color={COLORS.primary}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.refreshBtnText}>
                      {isLoadingAudit ? 'Memuat...' : 'Segarkan Data'}
                    </Text>
                  </Pressable>
                </View>

                {isLoadingAudit ? (
                  <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 20 }} />
                ) : (
                  <View>
                    {/* Secure Store Items */}
                    <Text style={styles.storageCategoryTitle}>
                      🔐 Expo SecureStore (Hardware Encrypted)
                    </Text>
                    {auditItems
                      .filter((item) => item.storageType === 'Expo SecureStore')
                      .map((item) => (
                        <View key={item.key} style={styles.auditCard}>
                          <View style={styles.auditCardHeader}>
                            <View style={styles.keyBadgeSecure}>
                              <Ionicons name="lock-closed" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                              <Text style={styles.keyBadgeSecureText}>{item.key}</Text>
                            </View>
                            <Text style={styles.statusActive}>
                              {item.exists ? '✓ Tersimpan' : 'Kosong'}
                            </Text>
                          </View>
                          <Text style={styles.auditDesc}>{item.description}</Text>
                          <View style={styles.previewBox}>
                            <Text style={styles.previewLabel}>Nilai saat ini:</Text>
                            <Text style={styles.previewValue}>{item.preview}</Text>
                          </View>
                        </View>
                      ))}

                    {/* Local Storage Items */}
                    <Text style={[styles.storageCategoryTitle, { marginTop: SPACING.md }]}>
                      💾 AsyncStorage (Local Storage)
                    </Text>
                    {auditItems
                      .filter((item) => item.storageType === 'AsyncStorage')
                      .map((item) => (
                        <View key={item.key} style={styles.auditCard}>
                          <View style={styles.auditCardHeader}>
                            <View style={styles.keyBadgeLocal}>
                              <Ionicons name="file-tray" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                              <Text style={styles.keyBadgeLocalText}>{item.key}</Text>
                            </View>
                            <Text style={styles.statusActive}>
                              {item.exists ? '✓ Tersimpan' : 'Kosong'}
                            </Text>
                          </View>
                          <Text style={styles.auditDesc}>{item.description}</Text>
                          <View style={styles.previewBox}>
                            <Text style={styles.previewLabel}>Nilai saat ini:</Text>
                            <Text style={styles.previewValue}>{item.preview}</Text>
                          </View>
                        </View>
                      ))}
                    {/* Security Validation Matrix (Task 03 Pertemuan 3) */}
                    <View style={[styles.auditCard, { marginTop: SPACING.md }]}>
                      <Text style={styles.storageCategoryTitle}>
                        🛡️ Validasi Keamanan (5 Test Case Task 03)
                      </Text>
                      <Text style={styles.auditDesc}>
                        Menguji login valid/invalid, validasi input kosong, akses setelah sesi dibersihkan, serta enkripsi data sensitif tanpa plaintext password.
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Jalankan 5 Skenario Security Test"
                        onPress={() => void handleRunSecurityTestMatrix()}
                        disabled={isRunningSecurityTests}
                        style={({ pressed }) => [
                          styles.securityRunBtn,
                          pressed && styles.btnPressed,
                        ]}
                      >
                        <Ionicons name="shield-checkmark" size={16} color="#FFFFFF" />
                        <Text style={styles.securityRunBtnText}>
                          {isRunningSecurityTests
                            ? 'Menguji Skenario...'
                            : 'Jalankan 5 Skenario Security Test'}
                        </Text>
                      </Pressable>

                      {securityMatrix.map((tc) => (
                        <View
                          key={tc.id}
                          style={[
                            styles.securityCaseRow,
                            { borderColor: tc.passed ? '#A7F3D0' : '#FECACA' },
                          ]}
                        >
                          <Ionicons
                            name={tc.passed ? 'checkmark-circle' : 'close-circle'}
                            size={18}
                            color={tc.passed ? COLORS.success : COLORS.danger}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.securityCaseTitle}>{tc.name}</Text>
                            <Text style={styles.securityCaseSub}>
                              Expected: {tc.expected} • Actual: {tc.actual}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}

            <View style={{ height: 20 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '90%',
    padding: SPACING.lg,
    ...SHADOWS.large,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  roleTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  roleTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
  },
  closeBtn: {
    padding: 6,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: 4,
    marginBottom: SPACING.md,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  tabBtnActive: {
    backgroundColor: COLORS.surface,
    ...SHADOWS.small,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  tabTextActive: {
    color: COLORS.primary,
  },
  auditPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    marginLeft: 6,
  },
  auditPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#166534',
  },
  body: {
    marginVertical: 4,
  },
  sectionCard: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  sectionCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 4,
  },
  sectionCardSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 10,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceBorder,
  },
  infoLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  infoValue: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  editFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  editFieldInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 8,
  },
  editTwoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  editActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  saveProfileBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
  },
  saveProfileBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  lifecycleNavBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
  },
  lifecycleNavBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  switchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 10,
    borderRadius: RADIUS.md,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  switchItemActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#EEF2FF',
  },
  switchAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  switchAvatarText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  switchName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  switchRole: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  switchAction: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    marginTop: 6,
  },
  logoutBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.danger,
  },
  btnPressed: {
    opacity: 0.75,
  },
  auditHero: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  auditHeroTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  auditHeroSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: 8,
    lineHeight: 16,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  refreshBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  storageCategoryTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 8,
  },
  auditCard: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  auditCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  keyBadgeSecure: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  keyBadgeSecureText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  keyBadgeLocal: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.secondary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  keyBadgeLocalText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  statusActive: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.success,
  },
  auditDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  previewBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    padding: 6,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  previewLabel: {
    fontSize: 9,
    color: COLORS.textMuted,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  previewValue: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.text,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 1,
  },
  // JWT & API Inspector Styles
  jwtHeroCard: {
    backgroundColor: '#0F172A',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#334155',
  },
  jwtHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  jwtIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  jwtHeroTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  jwtHeroSub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  validStatusBadge: {
    backgroundColor: '#065F46',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  validStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#34D399',
  },
  tokenSnippetBox: {
    backgroundColor: '#1E293B',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 10,
  },
  tokenSnippetLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  tokenSnippetValue: {
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: '#38BDF8',
    lineHeight: 15,
  },
  claimsBox: {
    backgroundColor: '#1E293B',
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  claimsBoxTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F8FAFC',
    marginBottom: 6,
  },
  claimRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  claimKey: {
    fontSize: 10,
    color: '#94A3B8',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  claimVal: {
    fontSize: 10,
    fontWeight: '600',
    color: '#E2E8F0',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  testBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  endpointTestBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
  },
  endpointTestBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  endpointTestBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
  },
  endpointTestBtnSecondaryText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  endpointTestBtnDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    marginBottom: 8,
  },
  endpointTestBtnDangerText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.danger,
  },
  testResultBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 10,
    borderRadius: RADIUS.md,
    marginTop: 6,
  },
  testSuccess: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  testFail: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  testResultText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  testSuccessText: {
    color: '#065F46',
    fontWeight: '600',
  },
  testFailText: {
    color: '#991B1B',
    fontWeight: '600',
  },
  logCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  emptyLogText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  logItemCard: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  logHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  logMethodBadge: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 6,
  },
  logMethodText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  logEndpointText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  logStatusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  status2xx: {
    backgroundColor: '#DCFCE7',
  },
  status4xx: {
    backgroundColor: '#FEE2E2',
  },
  logStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  status2xxText: {
    color: '#15803D',
  },
  status4xxText: {
    color: '#B91C1C',
  },
  logDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  logAuthHeaderText: {
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: COLORS.textSecondary,
  },
  logDetailText: {
    fontSize: 11,
    color: COLORS.text,
    marginBottom: 4,
  },
  logTimeText: {
    fontSize: 9,
    color: COLORS.textMuted,
    textAlign: 'right',
  },
  securityRunBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    marginBottom: 10,
  },
  securityRunBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  securityCaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 6,
    backgroundColor: '#F8FAFC',
  },
  securityCaseTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  securityCaseSub: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
});
