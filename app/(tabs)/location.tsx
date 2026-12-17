import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  Switch,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Header } from '../../components/Header';
import { KosMapView } from '../../components/KosMapView';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import {
  DEFAULT_KOS_GEOFENCE,
  FormattedAddress,
  GeofenceArea,
  GeofenceEventLog,
  GpsCoordinates,
  evaluateGeofence,
  getCurrentGpsLocation,
  requestLocationPermission,
  reverseGeocodeCoordinates,
  watchGpsLocation,
} from '../../services/locationService';

const RADIUS_OPTIONS = [100, 150, 300];

export default function LocationScreen() {
  const router = useRouter();
  const { settings, tasks, triggerNotification } = useApp();
  const { user } = useAuth();

  const kosDisplayName = user?.kosName || settings.kosName || 'RuangKos Melati 21';

  // Task 01: Permission & GPS state
  const [permissionStatus, setPermissionStatus] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [canAskAgain, setCanAskAgain] = useState<boolean>(true);
  const [isLoadingLocation, setIsLoadingLocation] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<GpsCoordinates | null>(null);
  const [isLiveTracking, setIsLiveTracking] = useState<boolean>(false);

  // Task 03A: Reverse Geocoding state
  const [address, setAddress] = useState<FormattedAddress | null>(null);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);

  // Task 03B: Geofencing state
  const [geofenceConfig, setGeofenceConfig] = useState<GeofenceArea>(DEFAULT_KOS_GEOFENCE);
  const geofenceArea = useMemo<GeofenceArea>(
    () => ({
      ...geofenceConfig,
      name: `Area ${kosDisplayName}`,
    }),
    [geofenceConfig, kosDisplayName]
  );
  const [isInsideGeofence, setIsInsideGeofence] = useState<boolean>(false);
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [geofenceEvents, setGeofenceEvents] = useState<GeofenceEventLog[]>([]);

  const prevInsideRef = useRef<boolean | null>(null);
  const watchSubscriptionRef = useRef<Location.LocationSubscription | null>(null);

  const pendingTasksCount = tasks.filter((t) => !t.isCompleted).length;

  // Evaluasi geofence dan memicu notifikasi saat masuk/keluar area kos
  const processGeofenceEvaluation = useCallback(
    (coords: GpsCoordinates, area: GeofenceArea) => {
      const { isInside, distanceMeters: dist } = evaluateGeofence(
        coords.latitude,
        coords.longitude,
        area
      );
      setIsInsideGeofence(isInside);
      setDistanceMeters(dist);

      const previousState = prevInsideRef.current;
      if (previousState !== isInside) {
        prevInsideRef.current = isInside;
        const nowStr = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        if (isInside) {
          const msg =
            pendingTasksCount > 0
              ? `Selamat datang kembali! Ada ${pendingTasksCount} tugas piket kebersihan yang menunggu hari ini.`
              : 'Selamat datang kembali di kos! Semua tugas piket hari ini sudah beres.';

          try {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch {}

          triggerNotification(`📍 Anda masuk ${area.name}`, msg);

          setGeofenceEvents((prev) => [
            {
              id: `geo-${Date.now()}`,
              type: 'ENTER',
              areaName: area.name,
              distanceMeters: dist,
              timestamp: nowStr,
              message: msg,
            },
            ...prev.slice(0, 9),
          ]);
        } else if (previousState === true) {
          const msg = `Anda meninggalkan ${area.name} (jarak ${dist} m dari titik kos).`;
          setGeofenceEvents((prev) => [
            {
              id: `geo-${Date.now()}`,
              type: 'EXIT',
              areaName: area.name,
              distanceMeters: dist,
              timestamp: nowStr,
              message: msg,
            },
            ...prev.slice(0, 9),
          ]);
        }
      }
    },
    [pendingTasksCount, triggerNotification]
  );

  // Task 03A: Jalankan Reverse Geocoding untuk koordinat terbaru
  const runReverseGeocode = useCallback(async (lat: number, lng: number) => {
    setIsGeocoding(true);
    try {
      const resolved = await reverseGeocodeCoordinates(lat, lng);
      setAddress(resolved);
    } catch (err) {
      console.warn('[LocationScreen] Reverse geocode error:', err);
    } finally {
      setIsGeocoding(false);
    }
  }, []);

  // Task 01: Ambil lokasi GPS saat ini + tangani permission
  const handleFetchLocation = useCallback(async () => {
    setLocationError(null);
    setIsLoadingLocation(true);

    try {
      const perm = await requestLocationPermission();
      setCanAskAgain(perm.canAskAgain);

      if (!perm.granted) {
        setPermissionStatus('denied');
        const msg = 'Izin lokasi ditolak. Aktifkan izin lokasi agar RuangKos dapat membaca koordinat GPS.';
        setLocationError(msg);
        Alert.alert('Izin Lokasi Diperlukan', msg);
        return;
      }

      setPermissionStatus('granted');
      const coords = await getCurrentGpsLocation();
      setUserLocation(coords);

      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}

      console.log(
        `[GPS Location] Lat=${coords.latitude.toFixed(6)}, Lng=${coords.longitude.toFixed(6)}, Accuracy=${coords.accuracy ?? 'N/A'}m`
      );

      processGeofenceEvaluation(coords, geofenceArea);
      await runReverseGeocode(coords.latitude, coords.longitude);
    } catch (err: any) {
      const msg = err?.message || 'Gagal mengambil koordinat GPS. Pastikan sinyal GPS aktif.';
      setLocationError(msg);
      Alert.alert('Gagal Mengambil Lokasi', msg);
    } finally {
      setIsLoadingLocation(false);
    }
  }, [geofenceArea, processGeofenceEvaluation, runReverseGeocode]);

  // Cek status izin awal saat layar dibuka
  useEffect(() => {
    let active = true;
    Location.getForegroundPermissionsAsync().then((perm) => {
      if (!active) return;
      if (perm.status === Location.PermissionStatus.GRANTED) {
        setPermissionStatus('granted');
        setCanAskAgain(perm.canAskAgain);
      } else if (perm.status === Location.PermissionStatus.DENIED) {
        setPermissionStatus('denied');
        setCanAskAgain(perm.canAskAgain);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Kelola subscription watchPositionAsync untuk live GPS tracking
  useEffect(() => {
    let mounted = true;

    const startWatch = async () => {
      const perm = await requestLocationPermission();
      if (!mounted) return;
      if (!perm.granted) {
        setPermissionStatus('denied');
        setIsLiveTracking(false);
        return;
      }
      setPermissionStatus('granted');

      watchSubscriptionRef.current = await watchGpsLocation(
        (coords) => {
          if (!mounted) return;
          setUserLocation(coords);
          processGeofenceEvaluation(coords, geofenceArea);
        },
        (errMsg) => {
          if (mounted) setLocationError(errMsg);
        }
      );
    };

    if (isLiveTracking) {
      startWatch();
    } else if (watchSubscriptionRef.current) {
      watchSubscriptionRef.current.remove();
      watchSubscriptionRef.current = null;
    }

    return () => {
      mounted = false;
      if (watchSubscriptionRef.current) {
        watchSubscriptionRef.current.remove();
        watchSubscriptionRef.current = null;
      }
    };
  }, [isLiveTracking, geofenceArea, processGeofenceEvaluation]);

  // Atur posisi GPS saat ini sebagai titik pusat Area Kos (memudahkan uji geofencing nyata)
  const handleSetCurrentAsKos = () => {
    if (!userLocation) {
      Alert.alert('Lokasi Belum Diambil', 'Tekan "Ambil Lokasi" terlebih dahulu untuk menetapkan lokasi kos.');
      return;
    }

    const updatedArea: GeofenceArea = {
      ...geofenceArea,
      subtitle: address?.fullAddress || `Lat ${userLocation.latitude.toFixed(4)}, Lng ${userLocation.longitude.toFixed(4)}`,
      latitude: userLocation.latitude,
      longitude: userLocation.longitude,
    };

    prevInsideRef.current = null;
    setGeofenceConfig(updatedArea);
    processGeofenceEvaluation(userLocation, updatedArea);
  };

  // Simulasi masuk atau keluar area kos untuk mempermudah pengujian indoor
  const handleSimulateGeofence = async (enterArea: boolean) => {
    prevInsideRef.current = enterArea ? false : true;

    const simulatedCoords: GpsCoordinates = enterArea
      ? {
          latitude: geofenceArea.latitude + 0.00015,
          longitude: geofenceArea.longitude + 0.00015,
          accuracy: 5.0,
          altitude: null,
          timestamp: Date.now(),
        }
      : {
          latitude: geofenceArea.latitude + 0.0045,
          longitude: geofenceArea.longitude + 0.0045,
          accuracy: 8.0,
          altitude: null,
          timestamp: Date.now(),
        };

    setUserLocation(simulatedCoords);
    processGeofenceEvaluation(simulatedCoords, geofenceArea);
    await runReverseGeocode(simulatedCoords.latitude, simulatedCoords.longitude);
  };

  const handleChangeRadius = (radiusMeters: number) => {
    const updatedArea: GeofenceArea = {
      ...geofenceArea,
      radiusMeters,
    };
    setGeofenceConfig(updatedArea);
    if (userLocation) {
      processGeofenceEvaluation(userLocation, updatedArea);
    }
  };

  return (
    <View style={styles.container}>
      <Header />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Page Heading */}
        <View style={styles.topSection}>
          <Text style={styles.pageTitle}>Lokasi & Area Kos 📍</Text>
          <Text style={styles.pageSub}>
            GPS lokasi penghuni, alamat otomatis & zona pengingat piket {kosDisplayName}.
          </Text>
        </View>

        {/* ============================================================
            TASK 01: IMPLEMENT GPS LOCATION
           ============================================================ */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <View style={[styles.iconCircle, { backgroundColor: '#EEF2FF' }]}>
                <Ionicons name="navigate" size={18} color={COLORS.primary} />
              </View>
              <View>
                <Text style={styles.cardTitle}>Lokasi Saat Ini (GPS)</Text>
                <Text style={styles.cardSub}>Task 01 • Expo Location API</Text>
              </View>
            </View>

            <View
              style={[
                styles.permBadge,
                permissionStatus === 'granted'
                  ? styles.permGranted
                  : permissionStatus === 'denied'
                    ? styles.permDenied
                    : styles.permUnknown,
              ]}
            >
              <Text
                style={[
                  styles.permText,
                  permissionStatus === 'granted'
                    ? { color: '#047857' }
                    : permissionStatus === 'denied'
                      ? { color: COLORS.danger }
                      : { color: COLORS.textSecondary },
                ]}
              >
                {permissionStatus === 'granted'
                  ? 'Izin Aktif'
                  : permissionStatus === 'denied'
                    ? 'Izin Ditolak'
                    : 'Belum Dicek'}
              </Text>
            </View>
          </View>

          {/* Coordinate Readout Rows */}
          <View style={styles.coordBox}>
            <View style={styles.coordRow}>
              <View style={styles.coordLabelWrap}>
                <Ionicons name="compass-outline" size={16} color={COLORS.primary} />
                <Text style={styles.coordLabel}>Latitude</Text>
              </View>
              <Text style={styles.coordValue}>
                {userLocation ? userLocation.latitude.toFixed(6) : '—'}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.coordRow}>
              <View style={styles.coordLabelWrap}>
                <Ionicons name="globe-outline" size={16} color={COLORS.primary} />
                <Text style={styles.coordLabel}>Longitude</Text>
              </View>
              <Text style={styles.coordValue}>
                {userLocation ? userLocation.longitude.toFixed(6) : '—'}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.coordRow}>
              <View style={styles.coordLabelWrap}>
                <Ionicons name="cellular-outline" size={16} color={COLORS.secondary} />
                <Text style={styles.coordLabel}>Accuracy</Text>
              </View>
              <Text style={[styles.coordValue, { color: COLORS.secondaryDark }]}>
                {userLocation?.accuracy !== null && userLocation?.accuracy !== undefined
                  ? `±${userLocation.accuracy.toFixed(1)} m`
                  : '—'}
              </Text>
            </View>
          </View>

          {locationError && (
            <View style={styles.errorBox}>
              <Ionicons name="warning-outline" size={16} color={COLORS.danger} style={{ marginRight: 6 }} />
              <Text style={styles.errorText}>{locationError}</Text>
            </View>
          )}

          {/* Live Tracking Toggle */}
          <View style={styles.liveRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>Pantau Pergerakan Real-Time</Text>
              <Text style={styles.liveSub}>Perbarui koordinat & geofence otomatis</Text>
            </View>
            <Switch
              value={isLiveTracking}
              onValueChange={setIsLiveTracking}
              trackColor={{ false: '#CBD5E1', true: COLORS.primaryLight }}
              thumbColor={isLiveTracking ? COLORS.primary : '#F8FAFC'}
            />
          </View>

          {/* Primary Button: Ambil Lokasi */}
          <View style={styles.btnRow}>
            <Pressable
              onPress={handleFetchLocation}
              disabled={isLoadingLocation}
              style={({ pressed }) => [
                styles.primaryBtn,
                isLoadingLocation && styles.btnDisabled,
                pressed && styles.pressed,
              ]}
            >
              {isLoadingLocation ? (
                <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
              ) : (
                <Ionicons name="locate" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              )}
              <Text style={styles.primaryBtnText}>
                {isLoadingLocation ? 'Mengambil Lokasi GPS...' : 'Ambil Lokasi'}
              </Text>
            </Pressable>

            {permissionStatus === 'denied' && !canAskAgain && (
              <Pressable
                onPress={() => Linking.openSettings()}
                style={({ pressed }) => [styles.settingsBtn, pressed && styles.pressed]}
              >
                <Ionicons name="settings-outline" size={18} color={COLORS.primary} />
              </Pressable>
            )}
          </View>
        </View>

        {/* ============================================================
            TASK 02: DISPLAY LOCATION ON MAP
           ============================================================ */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Peta Lokasi RuangKos</Text>
            <Text style={styles.sectionTag}>Task 02 • Maps SDK</Text>
          </View>

          <KosMapView
            userLocation={userLocation}
            geofenceArea={geofenceArea}
            isInsideGeofence={isInsideGeofence}
            distanceMeters={distanceMeters}
            addressLabel={address?.streetLine}
          />
        </View>

        {/* ============================================================
            TASK 03A: REVERSE GEOCODING (ALAMAT SAAT INI)
           ============================================================ */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <View style={[styles.iconCircle, { backgroundColor: '#F3E8FF' }]}>
                <Ionicons name="map-outline" size={18} color={COLORS.primaryDark} />
              </View>
              <View>
                <Text style={styles.cardTitle}>Alamat Saat Ini</Text>
                <Text style={styles.cardSub}>Task 03A • Reverse Geocoding</Text>
              </View>
            </View>

            {isGeocoding && <ActivityIndicator size="small" color={COLORS.primary} />}
          </View>

          {address ? (
            <View style={styles.addressBox}>
              <Text style={styles.addressStreet}>{address.streetLine}</Text>
              {address.districtLine ? (
                <Text style={styles.addressDetail}>{address.districtLine}</Text>
              ) : null}
              {address.cityLine ? (
                <Text style={styles.addressDetail}>{address.cityLine}</Text>
              ) : null}
              <View style={styles.addressFooter}>
                <Ionicons name="checkmark-circle" size={14} color={COLORS.success} style={{ marginRight: 5 }} />
                <Text style={styles.addressFull} numberOfLines={2}>
                  {address.fullAddress}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.emptyAddressBox}>
              <Text style={styles.emptyAddressText}>
                Tekan tombol &quot;Ambil Lokasi&quot; untuk menerjemahkan koordinat GPS menjadi alamat kos yang terbaca.
              </Text>
            </View>
          )}
        </View>

        {/* ============================================================
            TASK 03B: GEOFENCING (DETEKSI MASUK AREA KOS)
           ============================================================ */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: isInsideGeofence ? '#D1FAE5' : '#FEF3C7' },
                ]}
              >
                <Ionicons
                  name={isInsideGeofence ? 'shield-checkmark' : 'radio-outline'}
                  size={18}
                  color={isInsideGeofence ? COLORS.success : COLORS.warning}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Geofencing Area Kos</Text>
                <Text style={styles.cardSub}>Task 03B • Pengingat Piket Otomatis</Text>
              </View>
            </View>
          </View>

          {/* Status Banner Geofence */}
          <View
            style={[
              styles.geofenceStatusCard,
              isInsideGeofence ? styles.geofenceInsideCard : styles.geofenceOutsideCard,
            ]}
          >
            <View style={styles.geofenceStatusHeader}>
              <Ionicons
                name={isInsideGeofence ? 'notifications' : 'walk-outline'}
                size={20}
                color={isInsideGeofence ? '#047857' : '#B45309'}
                style={{ marginRight: 8 }}
              />
              <Text
                style={[
                  styles.geofenceStatusTitle,
                  { color: isInsideGeofence ? '#047857' : '#92400E' },
                ]}
              >
                {isInsideGeofence
                  ? `Anda masuk ${geofenceArea.name}`
                  : userLocation
                    ? `Di luar ${geofenceArea.name}`
                    : `Area Target: ${geofenceArea.name}`}
              </Text>
            </View>

            <Text style={styles.geofenceStatusDesc}>
              {isInsideGeofence
                ? pendingTasksCount > 0
                  ? `Selamat datang di kos! Ada ${pendingTasksCount} tugas kebersihan yang perlu dicek hari ini.`
                  : 'Selamat datang di kos! Semua tugas kebersihan hari ini sudah selesai.'
                : distanceMeters !== null
                  ? `Jarak Anda saat ini ${distanceMeters} meter dari titik pusat kos (radius zona ${geofenceArea.radiusMeters} m).`
                  : `Zona pengingat aktif dalam radius ${geofenceArea.radiusMeters} meter di sekitar ${geofenceArea.subtitle}.`}
            </Text>

            {isInsideGeofence && (
              <Pressable
                onPress={() => router.push('/(tabs)/checklist')}
                style={({ pressed }) => [styles.checklistShortcutBtn, pressed && styles.pressed]}
              >
                <Ionicons name="checkbox-outline" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.checklistShortcutText}>Buka Checklist Piket Hari Ini</Text>
              </Pressable>
            )}
          </View>

          {/* Radius Selector */}
          <Text style={styles.controlLabel}>Radius Area Geofence Kos:</Text>
          <View style={styles.radiusRow}>
            {RADIUS_OPTIONS.map((r) => (
              <Pressable
                key={r}
                onPress={() => handleChangeRadius(r)}
                style={[
                  styles.radiusPill,
                  geofenceArea.radiusMeters === r && styles.radiusPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.radiusPillText,
                    geofenceArea.radiusMeters === r && styles.radiusPillTextActive,
                  ]}
                >
                  {r} meter
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Action Helpers for Live & Simulated Testing */}
          <View style={styles.geoActionsGrid}>
            <Pressable
              onPress={handleSetCurrentAsKos}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            >
              <Ionicons name="home-outline" size={15} color={COLORS.primary} style={{ marginRight: 6 }} />
              <Text style={styles.secondaryBtnText}>Jadikan Lokasi Saya Titik Kos</Text>
            </Pressable>

            <View style={styles.simRow}>
              <Pressable
                onPress={() => handleSimulateGeofence(true)}
                style={({ pressed }) => [styles.simEnterBtn, pressed && styles.pressed]}
              >
                <Ionicons name="enter-outline" size={15} color="#047857" style={{ marginRight: 5 }} />
                <Text style={styles.simEnterText}>Simulasi Masuk Kos</Text>
              </Pressable>

              <Pressable
                onPress={() => handleSimulateGeofence(false)}
                style={({ pressed }) => [styles.simExitBtn, pressed && styles.pressed]}
              >
                <Ionicons name="exit-outline" size={15} color="#B45309" style={{ marginRight: 5 }} />
                <Text style={styles.simExitText}>Simulasi Keluar</Text>
              </Pressable>
            </View>
          </View>

          {/* Geofence Event Log */}
          {geofenceEvents.length > 0 && (
            <View style={styles.logSection}>
              <Text style={styles.logHeader}>Riwayat Event Geofence:</Text>
              {geofenceEvents.map((ev) => (
                <View key={ev.id} style={styles.logItem}>
                  <View
                    style={[
                      styles.logBadge,
                      { backgroundColor: ev.type === 'ENTER' ? '#D1FAE5' : '#FEF3C7' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.logBadgeText,
                        { color: ev.type === 'ENTER' ? '#047857' : '#B45309' },
                      ]}
                    >
                      {ev.type}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logMessage}>{ev.message}</Text>
                    <Text style={styles.logMeta}>
                      {ev.timestamp} • Jarak {ev.distanceMeters} m
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
  },
  topSection: {
    marginBottom: SPACING.md,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
  },
  pageSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  cardSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  permBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  permGranted: {
    backgroundColor: '#D1FAE5',
  },
  permDenied: {
    backgroundColor: '#FEE2E2',
  },
  permUnknown: {
    backgroundColor: COLORS.surfaceMuted,
  },
  permText: {
    fontSize: 11,
    fontWeight: '700',
  },
  coordBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.sm + 4,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    marginBottom: SPACING.md,
  },
  coordRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  coordLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  coordLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  coordValue: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    fontFamily: 'monospace',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.surfaceBorder,
    marginVertical: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    paddingHorizontal: 2,
  },
  liveTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  liveSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    ...SHADOWS.small,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.7,
  },
  settingsBtn: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  sectionBlock: {
    marginBottom: SPACING.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  sectionTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  addressBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  addressStreet: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 2,
  },
  addressDetail: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  addressFooter: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
  },
  addressFull: {
    flex: 1,
    fontSize: 11,
    color: COLORS.textMuted,
    lineHeight: 16,
  },
  emptyAddressBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.surfaceBorder,
  },
  emptyAddressText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  geofenceStatusCard: {
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
  },
  geofenceInsideCard: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  geofenceOutsideCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  geofenceStatusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  geofenceStatusTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  geofenceStatusDesc: {
    fontSize: 12,
    color: COLORS.text,
    lineHeight: 18,
  },
  checklistShortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.md,
    paddingVertical: 9,
    marginTop: 10,
  },
  checklistShortcutText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  controlLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  radiusRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.md,
  },
  radiusPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    alignItems: 'center',
  },
  radiusPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  radiusPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  radiusPillTextActive: {
    color: '#FFFFFF',
  },
  geoActionsGrid: {
    gap: 8,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  simRow: {
    flexDirection: 'row',
    gap: 8,
  },
  simEnterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  simEnterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#047857',
  },
  simExitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  simExitText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  logSection: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
  },
  logHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 8,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
    gap: 8,
  },
  logBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    marginTop: 2,
  },
  logBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  logMessage: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '600',
  },
  logMeta: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
