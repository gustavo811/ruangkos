import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import MapView, { Circle, Marker, Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { KosMapViewProps } from './KosMapView.types';

export const KosMapView: React.FC<KosMapViewProps> = ({
  userLocation,
  geofenceArea,
  isInsideGeofence,
  distanceMeters,
  addressLabel,
}) => {
  const mapRef = useRef<MapView | null>(null);

  const initialLat = userLocation?.latitude ?? geofenceArea.latitude;
  const initialLng = userLocation?.longitude ?? geofenceArea.longitude;

  const initialRegion: Region = {
    latitude: initialLat,
    longitude: initialLng,
    latitudeDelta: 0.005,
    longitudeDelta: 0.005,
  };

  const regionRef = useRef<Region>(initialRegion);

  // Pusatkan kamera peta otomatis saat koordinat user pertama kali diperoleh atau berubah
  useEffect(() => {
    if (!userLocation) return;
    const nextRegion: Region = {
      latitude: userLocation.latitude,
      longitude: userLocation.longitude,
      latitudeDelta: 0.0045,
      longitudeDelta: 0.0045,
    };
    regionRef.current = nextRegion;
    mapRef.current?.animateToRegion(nextRegion, 600);
  }, [userLocation]);

  const handleFocusUser = () => {
    if (!userLocation) return;
    const target: Region = {
      latitude: userLocation.latitude,
      longitude: userLocation.longitude,
      latitudeDelta: 0.004,
      longitudeDelta: 0.004,
    };
    regionRef.current = target;
    mapRef.current?.animateToRegion(target, 500);
  };

  const handleFocusKos = () => {
    const target: Region = {
      latitude: geofenceArea.latitude,
      longitude: geofenceArea.longitude,
      latitudeDelta: 0.0045,
      longitudeDelta: 0.0045,
    };
    regionRef.current = target;
    mapRef.current?.animateToRegion(target, 500);
  };

  const handleZoom = (factor: number) => {
    const current = regionRef.current;
    const nextLatDelta = Math.min(Math.max(current.latitudeDelta * factor, 0.001), 0.2);
    const nextLngDelta = Math.min(Math.max(current.longitudeDelta * factor, 0.001), 0.2);
    const target: Region = {
      ...current,
      latitudeDelta: nextLatDelta,
      longitudeDelta: nextLngDelta,
    };
    regionRef.current = target;
    mapRef.current?.animateToRegion(target, 300);
  };

  const activeLat = userLocation?.latitude ?? geofenceArea.latitude;
  const activeLng = userLocation?.longitude ?? geofenceArea.longitude;

  return (
    <View style={styles.mapWrapper}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialRegion}
        onRegionChangeComplete={(newRegion) => {
          regionRef.current = newRegion;
        }}
        showsUserLocation={Boolean(userLocation)}
        showsMyLocationButton={false}
        showsCompass={false}
      >
        {/* Task 03B: Area Geofence Kos (Circle) */}
        <Circle
          center={{
            latitude: geofenceArea.latitude,
            longitude: geofenceArea.longitude,
          }}
          radius={geofenceArea.radiusMeters}
          strokeWidth={2}
          strokeColor={isInsideGeofence ? COLORS.success : COLORS.primary}
          fillColor={
            isInsideGeofence ? 'rgba(16, 185, 129, 0.18)' : 'rgba(108, 92, 231, 0.18)'
          }
        />

        {/* Marker Area Geofence Kos */}
        <Marker
          coordinate={{
            latitude: geofenceArea.latitude,
            longitude: geofenceArea.longitude,
          }}
          title={geofenceArea.name}
          description={`Radius Geofence ${geofenceArea.radiusMeters}m • ${geofenceArea.subtitle}`}
          pinColor={COLORS.primary}
        />

        {/* Task 02: Marker Lokasi Pengguna Saat Ini */}
        {userLocation && (
          <Marker
            coordinate={{
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
            }}
            title="Lokasi Saya (Penghuni Kos)"
            description={
              addressLabel ||
              `Lat: ${userLocation.latitude.toFixed(4)}, Lng: ${userLocation.longitude.toFixed(4)}`
            }
            pinColor={COLORS.accent}
          />
        )}
      </MapView>

      {/* Kartu Info Mengambang Atas (Task 02 UI) */}
      <View style={styles.topFloatingCard}>
        <View style={styles.floatingPinBadge}>
          <Ionicons name="location" size={16} color="#FFFFFF" />
        </View>
        <View style={styles.floatingTextWrap}>
          <Text style={styles.floatingTitle}>
            {userLocation ? 'Lokasi Saya' : geofenceArea.name}
          </Text>
          <Text style={styles.floatingCoords}>
            Lat: {activeLat.toFixed(4)}, Lng: {activeLng.toFixed(4)}
          </Text>
        </View>
        <View
          style={[
            styles.zoneBadge,
            isInsideGeofence ? styles.zoneBadgeInside : styles.zoneBadgeOutside,
          ]}
        >
          <Text
            style={[
              styles.zoneBadgeText,
              { color: isInsideGeofence ? '#047857' : COLORS.primaryDark },
            ]}
          >
            {isInsideGeofence ? 'Di Area Kos' : distanceMeters !== null ? `${distanceMeters}m` : 'Zona Kos'}
          </Text>
        </View>
      </View>

      {/* Kontrol Kamera Peta Sisi Kanan (Recenter, Fokus Kos, Zoom +/-) */}
      <View style={styles.mapControls}>
        <Pressable
          onPress={handleFocusUser}
          disabled={!userLocation}
          style={({ pressed }) => [
            styles.controlBtn,
            !userLocation && styles.controlBtnDisabled,
            pressed && styles.pressed,
          ]}
          accessibilityLabel="Pusatkan ke lokasi saya"
        >
          <Ionicons name="locate" size={19} color={COLORS.primary} />
        </Pressable>

        <Pressable
          onPress={handleFocusKos}
          style={({ pressed }) => [styles.controlBtn, pressed && styles.pressed]}
          accessibilityLabel="Pusatkan ke area kos"
        >
          <Ionicons name="home" size={18} color={COLORS.secondary} />
        </Pressable>

        <Pressable
          onPress={() => handleZoom(0.55)}
          style={({ pressed }) => [styles.controlBtn, pressed && styles.pressed]}
          accessibilityLabel="Perbesar peta"
        >
          <Ionicons name="add" size={20} color={COLORS.text} />
        </Pressable>

        <Pressable
          onPress={() => handleZoom(1.7)}
          style={({ pressed }) => [styles.controlBtn, pressed && styles.pressed]}
          accessibilityLabel="Perkecil peta"
        >
          <Ionicons name="remove" size={20} color={COLORS.text} />
        </Pressable>
      </View>

      {/* Pill Label Area Geofence Bawah Peta */}
      <View
        style={[
          styles.geofencePill,
          isInsideGeofence ? styles.geofencePillInside : styles.geofencePillOutside,
        ]}
      >
        <Ionicons
          name={isInsideGeofence ? 'checkmark-circle' : 'radio-button-on'}
          size={15}
          color={isInsideGeofence ? COLORS.success : COLORS.primary}
          style={{ marginRight: 6 }}
        />
        <Text style={styles.geofencePillText} numberOfLines={1}>
          {isInsideGeofence
            ? `Masuk ${geofenceArea.name} (Radius ${geofenceArea.radiusMeters}m)`
            : `${geofenceArea.name} • Radius ${geofenceArea.radiusMeters}m`}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  mapWrapper: {
    height: 310,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    backgroundColor: COLORS.surfaceMuted,
    position: 'relative',
    ...SHADOWS.medium,
  },
  map: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  topFloatingCard: {
    position: 'absolute',
    top: SPACING.sm + 4,
    left: SPACING.sm + 4,
    right: SPACING.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  floatingPinBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  floatingTextWrap: {
    flex: 1,
  },
  floatingTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  floatingCoords: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontFamily: 'monospace',
    marginTop: 1,
  },
  zoneBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginLeft: 8,
  },
  zoneBadgeInside: {
    backgroundColor: '#D1FAE5',
  },
  zoneBadgeOutside: {
    backgroundColor: '#EEF2FF',
  },
  zoneBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  mapControls: {
    position: 'absolute',
    right: SPACING.sm + 4,
    bottom: 48,
    gap: 8,
  },
  controlBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  controlBtnDisabled: {
    opacity: 0.45,
  },
  pressed: {
    transform: [{ scale: 0.95 }],
    opacity: 0.85,
  },
  geofencePill: {
    position: 'absolute',
    left: SPACING.sm + 4,
    right: SPACING.sm + 4,
    bottom: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    ...SHADOWS.small,
  },
  geofencePillInside: {
    borderColor: '#6EE7B7',
  },
  geofencePillOutside: {
    borderColor: '#C7D2FE',
  },
  geofencePillText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
});
