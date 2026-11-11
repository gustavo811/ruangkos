import React, { useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { ProjectInfoModal } from './ProjectInfoModal';
import { UserProfileModal } from './UserProfileModal';
import { SensorMotionModal } from './SensorMotionModal';

export const Header: React.FC = () => {
  const { settings, triggerNotification, tasks } = useApp();
  const { user } = useAuth();
  const [modalVisible, setModalVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [sensorModalVisible, setSensorModalVisible] = useState(false);

  // Quick action to test auto notification
  const handleTestNotification = () => {
    const pending = tasks.filter(t => !t.isCompleted);
    if (pending.length > 0) {
      const first = pending[0];
      triggerNotification(
        '🔔 Pengingat Kebersihan Kos!',
        `Jangan lupa tugas "${first.title}" (Jam ${first.time})`
      );
    } else {
      triggerNotification(
        '✨ Semua Kos Bersih!',
        'Luar biasa! Tidak ada tugas kebersihan yang tertunda hari ini.'
      );
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
        <View style={styles.logoBadge}>
          <Ionicons name="sparkles" size={20} color="#FFFFFF" />
        </View>
        <View>
          <View style={styles.titleRow}>
            <Text style={styles.appName}>RuangKos</Text>
            <View style={styles.kelompokChip}>
              <Text style={styles.kelompokText}>K-21</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>{user?.kosName || settings.kosName || 'RuangKos Melati 21'}</Text>
        </View>
      </View>

      <View style={styles.rightRow}>
        {/* Tombol Uji Sensor Accelerometer (Week 7) */}
        <Pressable 
          onPress={() => setSensorModalVisible(true)} 
          style={({ pressed }) => [styles.sensorBtn, pressed && styles.pressed]}
        >
          <Ionicons name="hardware-chip-outline" size={19} color={COLORS.primary} />
          <View style={styles.weekBadge}>
            <Text style={styles.weekBadgeText}>W7</Text>
          </View>
        </Pressable>

        <Pressable 
          onPress={handleTestNotification} 
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="notifications-outline" size={20} color={COLORS.text} />
          <View style={styles.notificationDot} />
        </Pressable>

        <Pressable 
          onPress={() => setModalVisible(true)} 
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="information-circle-outline" size={20} color={COLORS.primary} />
        </Pressable>

        {user ? (
          <Pressable
            onPress={() => setProfileModalVisible(true)}
            style={({ pressed }) => [
              styles.userAvatarBtn,
              { backgroundColor: user.avatarColor || COLORS.primary },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.userAvatarText}>{user.name[0]}</Text>
            <View style={styles.onlineBadge} />
          </Pressable>
        ) : null}
      </View>

      <SensorMotionModal
        visible={sensorModalVisible}
        onClose={() => setSensorModalVisible(false)}
      />

      <ProjectInfoModal 
        visible={modalVisible} 
        onClose={() => setModalVisible(false)} 
      />

      <UserProfileModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: 54, // Safe top spacing for mobile status bar
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceBorder,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoBadge: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  appName: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: -0.3,
  },
  kelompokChip: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    marginLeft: 6,
  },
  kelompokText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sensorBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    position: 'relative',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  weekBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 6,
  },
  weekBadgeText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    position: 'relative',
  },
  notificationDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
  },
  infoBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userAvatarBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
    position: 'relative',
    ...SHADOWS.small,
  },
  userAvatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.secondary,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.96 }],
  },
});
