import React, { useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useSensor } from '../context/SensorContext';
import { useNotifications } from '../context/NotificationContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { ProjectInfoModal } from './ProjectInfoModal';
import { UserProfileModal } from './UserProfileModal';
import { SensorMotionModal } from './SensorMotionModal';

export const Header: React.FC = () => {
  const router = useRouter();
  const { settings, themeColors } = useApp();
  const { user } = useAuth();
  const { isShaking, vibrationActive, shakeCount } = useSensor();
  const { unreadCount, permissionStatus } = useNotifications();
  const [modalVisible, setModalVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [sensorModalVisible, setSensorModalVisible] = useState(false);

  const handleOpenNotifications = () => {
    router.push('/notifications' as any);
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: themeColors.surface,
          borderBottomColor: themeColors.surfaceBorder,
        },
      ]}
    >
      <View style={styles.leftRow}>
        <View style={styles.logoBadge}>
          <Ionicons name="sparkles" size={20} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.appName, { color: themeColors.text }]} numberOfLines={1}>
              RuangKos
            </Text>
            <View style={styles.kelompokChip}>
              <Text style={styles.kelompokText}>K-21</Text>
            </View>
          </View>
          <Text style={[styles.subtitle, { color: themeColors.textSecondary }]} numberOfLines={1}>
            {user?.kosName || settings.kosName || 'RuangKos Melati 21'}
          </Text>
        </View>
      </View>

      <View style={styles.rightRow}>
        {/* Sensor API Quick Shortcut & Live Shake Status */}
        <Pressable
          onPress={() => router.push('/(tabs)/sensor' as any)}
          style={({ pressed }) => [
            styles.iconBtn,
            (isShaking || vibrationActive) && styles.sensorBtnShaking,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name={isShaking ? 'flash' : 'hardware-chip-outline'}
            size={19}
            color={isShaking ? '#DC2626' : COLORS.primary}
          />
          {shakeCount > 0 && !isShaking && (
            <View style={styles.sensorBadgeDot}>
              <Text style={styles.sensorBadgeDotText}>{shakeCount > 9 ? '9+' : shakeCount}</Text>
            </View>
          )}
          {isShaking && <View style={styles.sensorShakeDot} />}
        </Pressable>

        <Pressable
          onPress={() => router.push('/location' as any)}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="location-outline" size={19} color={COLORS.secondary} />
        </Pressable>

        <Pressable 
          onPress={handleOpenNotifications} 
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons
            name={unreadCount > 0 ? 'notifications' : 'notifications-outline'}
            size={20}
            color={unreadCount > 0 ? COLORS.primary : COLORS.text}
          />
          {unreadCount > 0 ? (
            <View style={styles.notifCountBadge}>
              <Text style={styles.notifCountText}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </Text>
            </View>
          ) : permissionStatus !== 'granted' ? (
            <View style={styles.notificationDot} />
          ) : null}
        </Pressable>

        <Pressable 
          onPress={() => setModalVisible(true)} 
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="information-circle-outline" size={20} color={COLORS.primary} />
        </Pressable>

        {user ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buka Profil, Token JWT, dan Audit Keamanan"
            onPress={() => setProfileModalVisible(true)}
            hitSlop={6}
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
    paddingHorizontal: SPACING.md,
    paddingTop: 52, // Safe top spacing for mobile status bar
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceBorder,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  logoBadge: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  appName: {
    fontSize: 18,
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
    flexShrink: 0,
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
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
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
  notifCountBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  notifCountText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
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
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 2,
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
  sensorBtnShaking: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  sensorBadgeDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: COLORS.primary,
    borderRadius: 7,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  sensorBadgeDotText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sensorShakeDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
});
