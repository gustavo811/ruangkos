import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  Pressable,
  ScrollView,
  Vibration,
  Switch,
  Platform,
} from 'react-native';
import { Accelerometer } from 'expo-sensors';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

interface SensorMotionModalProps {
  visible: boolean;
  onClose: () => void;
}

export const SensorMotionModal: React.FC<SensorMotionModalProps> = ({
  visible,
  onClose,
}) => {
  const { roommates, rotateWeeklySchedule } = useApp();

  // Task 01: State untuk menyimpan data sensor { x, y, z }
  const [sensorData, setSensorData] = useState<{ x: number; y: number; z: number }>({
    x: 0,
    y: 0,
    z: 0,
  });

  // Task 03: State interaksi dan deteksi goyangan
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [isSensorActive, setIsSensorActive] = useState<boolean>(true);
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [shakeCount, setShakeCount] = useState<number>(0);
  const [chosenRoommate, setChosenRoommate] = useState<string | null>(null);

  // Ambang batas goyangan (threshold)
  const THRESHOLD = 1.78;
  const lastShakeTime = useRef<number>(0);
  const subscriptionRef = useRef<any>(null);
  const shakeResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Task 01: Setup listener Accelerometer saat modal dibuka
  useEffect(() => {
    let isMounted = true;

    if (!visible) {
      if (subscriptionRef.current) {
        subscriptionRef.current.remove();
        subscriptionRef.current = null;
      }
      return;
    }

    const startListening = async () => {
      try {
        if (Platform.OS === 'web') {
          if (isMounted) setIsAvailable(false);
          return;
        }
        const available = await Accelerometer.isAvailableAsync();
        if (isMounted) setIsAvailable(available);

        if (!available) {
          console.warn('[Sensor] Accelerometer tidak tersedia di perangkat atau simulator ini.');
          return;
        }

        // Set interval pembaruan sensor (100ms)
        Accelerometer.setUpdateInterval(100);

        subscriptionRef.current = Accelerometer.addListener(({ x, y, z }) => {
          if (!isMounted) return;

          // Task 01 & 02: Tampilkan nilai X, Y, Z di Console
          console.log(
            `Accelerometer: x=${x.toFixed(2)}, y=${y.toFixed(2)}, z=${z.toFixed(2)}`
          );

          setSensorData({ x, y, z });

          // Task 03: Hitung magnitudo akselerasi
          const magnitude = Math.sqrt(x * x + y * y + z * z);
          const now = Date.now();

          // Deteksi gerakan melebihi ambang batas (threshold) dengan jeda 800ms
          if (magnitude > THRESHOLD && now - lastShakeTime.current > 800) {
            lastShakeTime.current = now;
            setIsShaking(true);
            setShakeCount((prev) => prev + 1);

            console.log(
              `Accelerometer: x=${x.toFixed(2)}, y=${y.toFixed(2)}, z=${z.toFixed(2)} -> Gerakan terdeteksi!`
            );

            // Task 03: Umpan balik Getaran (Vibration 500ms)
            try {
              Vibration.vibrate(500);
            } catch (vErr) {
              console.log('[Vibration] Feedback:', vErr);
            }

            // Interaksi Tematik RuangKos: Acak giliran piket anak kos saat HP dikocok
            if (roommates && roommates.length > 0) {
              const randomIndex = Math.floor(Math.random() * roommates.length);
              const selected = roommates[randomIndex];
              setChosenRoommate(selected.name);
            }
            void rotateWeeklySchedule();

            // Reset status tampilan setelah 1.5 detik (disimpan di ref agar dibersihkan saat unmount)
            if (shakeResetTimerRef.current) {
              clearTimeout(shakeResetTimerRef.current);
            }
            shakeResetTimerRef.current = setTimeout(() => {
              if (isMounted) setIsShaking(false);
            }, 1500);
          }
        });
      } catch (err) {
        console.error('[Sensor Error]', err);
      }
    };

    if (isSensorActive) {
      startListening();
    } else if (subscriptionRef.current) {
      subscriptionRef.current.remove();
      subscriptionRef.current = null;
    }

    return () => {
      isMounted = false;
      if (subscriptionRef.current) {
        subscriptionRef.current.remove();
        subscriptionRef.current = null;
      }
      if (shakeResetTimerRef.current) {
        clearTimeout(shakeResetTimerRef.current);
        shakeResetTimerRef.current = null;
      }
    };
  }, [visible, isSensorActive, roommates, rotateWeeklySchedule]);

  // Normalisasi persentase untuk visualizer bar
  const getBarWidth = (val: number) => {
    const absVal = Math.min(Math.abs(val) * 50, 100);
    return `${absVal.toFixed(0)}%` as any;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerIconWrapper}>
                <Ionicons name="hardware-chip" size={20} color={COLORS.primary} />
              </View>
              <View>
                <Text style={styles.modalTitle}>Sensor Gerak RuangKos</Text>
                <Text style={styles.modalSub}>Accelerometer & Shake Interaction (Week 7)</Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={22} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={styles.scrollBody} showsVerticalScrollIndicator={false}>
            {/* Status Device Sensor */}
            <View style={styles.statusRow}>
              <View style={styles.statusPill}>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: isAvailable && isSensorActive ? COLORS.success : COLORS.warning },
                  ]}
                />
                <Text style={styles.statusText}>
                  {isAvailable
                    ? isSensorActive
                      ? 'Sensor Aktif (100ms)'
                      : 'Sensor Dijeda'
                    : 'Simulator / Sensor Tidak Ada'}
                </Text>
              </View>

              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Aktifkan</Text>
                <Switch
                  value={isSensorActive}
                  onValueChange={setIsSensorActive}
                  trackColor={{ false: '#CBD5E1', true: COLORS.primaryLight }}
                  thumbColor={isSensorActive ? COLORS.primary : '#F1F5F9'}
                />
              </View>
            </View>

            {/* Task 03: Status UI Goyang Terdeteksi */}
            <View
              style={[
                styles.interactionCard,
                isShaking && styles.interactionCardActive,
              ]}
            >
              <View style={styles.shakeIconRow}>
                <Ionicons
                  name={isShaking ? 'phone-portrait' : 'phone-portrait-outline'}
                  size={36}
                  color={isShaking ? COLORS.accent : COLORS.primary}
                />
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text
                    style={[
                      styles.interactionTitle,
                      isShaking && styles.interactionTitleActive,
                    ]}
                  >
                    {isShaking ? '🧹 Goyang Terdeteksi!' : 'Siap Mendeteksi Gerakan'}
                  </Text>
                  <Text style={styles.interactionSub}>
                    {isShaking
                      ? 'Getaran aktif (Vibration 500ms) • Ambang batas tercapai!'
                      : 'Goyangkan smartphone Anda untuk menguji sensor getar kos.'}
                  </Text>
                </View>
              </View>

              {/* Interaksi Tema RuangKos: Hasil Kocok Undian Piket */}
              {chosenRoommate && (
                <View style={styles.lotteryBox}>
                  <Text style={styles.lotteryLabel}>🎯 Hasil Undian Piket Otomatis:</Text>
                  <Text style={styles.lotteryName}>
                    {chosenRoommate} bertugas piket hari ini!
                  </Text>
                </View>
              )}

              <View style={styles.shakeMetaRow}>
                <Text style={styles.shakeMetaText}>
                  Total Goyangan: <Text style={styles.boldText}>{shakeCount}</Text> kali
                </Text>
                <Text style={styles.shakeMetaText}>
                  Ambang Threshold: <Text style={styles.boldText}>{THRESHOLD}G</Text>
                </Text>
              </View>
            </View>

            {/* Task 01 & Task 02: Tampilan Nilai X, Y, Z & Visualizer */}
            <Text style={styles.sectionTitle}>Data Accelerometer Real-Time</Text>

            <View style={styles.coordsGrid}>
              {/* Sumbu X */}
              <View style={styles.coordCard}>
                <Text style={[styles.coordAxis, { color: '#EF4444' }]}>Sumbu X</Text>
                <Text style={styles.coordValue}>{sensorData.x.toFixed(2)}</Text>
                <Text style={styles.coordUnit}>m/s²</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: getBarWidth(sensorData.x), backgroundColor: '#EF4444' },
                    ]}
                  />
                </View>
              </View>

              {/* Sumbu Y */}
              <View style={styles.coordCard}>
                <Text style={[styles.coordAxis, { color: '#10B981' }]}>Sumbu Y</Text>
                <Text style={styles.coordValue}>{sensorData.y.toFixed(2)}</Text>
                <Text style={styles.coordUnit}>m/s²</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: getBarWidth(sensorData.y), backgroundColor: '#10B981' },
                    ]}
                  />
                </View>
              </View>

              {/* Sumbu Z */}
              <View style={styles.coordCard}>
                <Text style={[styles.coordAxis, { color: '#3B82F6' }]}>Sumbu Z</Text>
                <Text style={styles.coordValue}>{sensorData.z.toFixed(2)}</Text>
                <Text style={styles.coordUnit}>m/s²</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: getBarWidth(sensorData.z), backgroundColor: '#3B82F6' },
                    ]}
                  />
                </View>
              </View>
            </View>

            {/* Checklist Penugasan Week 7 */}
            <View style={styles.checklistCard}>
              <Text style={styles.checklistTitle}>Kriteria Week 7 Terpenuhi:</Text>
              <View style={styles.checkItem}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.checkText}>Sensor API (expo-sensors) berhasil digunakan</Text>
              </View>
              <View style={styles.checkItem}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.checkText}>Nilai X, Y, Z ditampilkan di Console & UI secara live</Text>
              </View>
              <View style={styles.checkItem}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.checkText}>Deteksi gerakan dengan ambang batas (Threshold {THRESHOLD})</Text>
              </View>
              <View style={styles.checkItem}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.checkText}>Notifikasi getaran fisik perangkat (Vibration 500ms)</Text>
              </View>
              <View style={styles.checkItem}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.checkText}>Status dinamis di UI sesuai tema piket RuangKos</Text>
              </View>
            </View>

            <View style={{ height: 24 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '90%',
    paddingTop: SPACING.md,
    ...SHADOWS.large,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceBorder,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  closeButton: {
    padding: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
  },
  scrollBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toggleLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginRight: 6,
    fontWeight: '600',
  },
  interactionCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.surfaceBorder,
    marginBottom: SPACING.lg,
  },
  interactionCardActive: {
    backgroundColor: '#FFF1F2',
    borderColor: COLORS.accent,
  },
  shakeIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  interactionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  interactionTitleActive: {
    color: COLORS.accent,
  },
  interactionSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  lotteryBox: {
    marginTop: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  lotteryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  lotteryName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 2,
  },
  shakeMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
  },
  shakeMetaText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  boldText: {
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
  },
  coordsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  coordCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginHorizontal: 3,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  coordAxis: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  coordValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  coordUnit: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  barTrack: {
    width: '100%',
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  checklistCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  checklistTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803D',
    marginBottom: SPACING.xs,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  checkText: {
    fontSize: 12,
    color: '#166534',
    marginLeft: 8,
    fontWeight: '600',
  },
});
