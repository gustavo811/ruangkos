import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { KosMapViewProps } from './KosMapView.types';

/**
 * Fallback tampilan peta untuk platform Web (karena react-native-maps hanya untuk iOS/Android).
 */
export const KosMapView: React.FC<KosMapViewProps> = ({
  userLocation,
  geofenceArea,
  isInsideGeofence,
  distanceMeters,
}) => {
  const activeLat = userLocation?.latitude ?? geofenceArea.latitude;
  const activeLng = userLocation?.longitude ?? geofenceArea.longitude;

  const openExternalMap = () => {
    const url = `https://www.openstreetmap.org/?mlat=${activeLat}&mlon=${activeLng}#map=17/${activeLat}/${activeLng}`;
    Linking.openURL(url);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.pinCircle}>
          <Ionicons name="map" size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{userLocation ? 'Lokasi Saya' : geofenceArea.name}</Text>
          <Text style={styles.coords}>
            Lat: {activeLat.toFixed(4)}, Lng: {activeLng.toFixed(4)}
          </Text>
        </View>
        <View
          style={[
            styles.statusPill,
            { backgroundColor: isInsideGeofence ? '#D1FAE5' : '#EEF2FF' },
          ]}
        >
          <Text
            style={[
              styles.statusText,
              { color: isInsideGeofence ? '#047857' : COLORS.primaryDark },
            ]}
          >
            {isInsideGeofence ? 'Di Area Kos' : distanceMeters !== null ? `${distanceMeters}m` : 'Zona Kos'}
          </Text>
        </View>
      </View>

      <View style={styles.radarBox}>
        <View
          style={[
            styles.radarOuter,
            {
              borderColor: isInsideGeofence ? COLORS.success : COLORS.primary,
              backgroundColor: isInsideGeofence
                ? 'rgba(16, 185, 129, 0.14)'
                : 'rgba(108, 92, 231, 0.14)',
            },
          ]}
        >
          <Ionicons name="home" size={22} color={COLORS.primary} />
          <Text style={styles.radarText}>{geofenceArea.name}</Text>
          <Text style={styles.radarSub}>Radius {geofenceArea.radiusMeters}m</Text>
        </View>
      </View>

      <Pressable onPress={openExternalMap} style={styles.openMapBtn}>
        <Ionicons name="open-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
        <Text style={styles.openMapText}>Buka di OpenStreetMap (Web)</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.medium,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  pinCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  coords: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontFamily: 'monospace',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  radarBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },
  radarOuter: {
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.sm,
  },
  radarText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
    marginTop: 6,
  },
  radarSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  openMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  openMapText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
