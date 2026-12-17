<<<<<<< HEAD
import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface GpsCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  timestamp: number;
}

export interface FormattedAddress {
  fullAddress: string;
  streetLine: string;
  districtLine: string;
  cityLine: string;
  source: 'expo-location' | 'nominatim' | 'coordinates';
}

export interface GeofenceArea {
  id: string;
  name: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface GeofenceEventLog {
  id: string;
  type: 'ENTER' | 'EXIT';
  areaName: string;
  distanceMeters: number;
  timestamp: string;
  message: string;
}

// Preset lokasi kos bertema RuangKos (sekitar Jl. Raya Tlogomas, Malang)
export const DEFAULT_KOS_GEOFENCE: GeofenceArea = {
  id: 'ruangkos-melati-21',
  name: 'Area RuangKos Melati 21',
  subtitle: 'Jl. Raya Tlogomas No. 246, Lowokwaru, Kota Malang',
  latitude: -7.9212,
  longitude: 112.5973,
  radiusMeters: 150,
};

/**
 * Meminta izin akses lokasi Foreground (Task 01)
 */
export async function requestLocationPermission(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
  status: Location.PermissionStatus;
}> {
  const existing = await Location.getForegroundPermissionsAsync();
  if (existing.status === Location.PermissionStatus.GRANTED) {
    return {
      granted: true,
      canAskAgain: existing.canAskAgain,
      status: existing.status,
    };
  }

  const requested = await Location.requestForegroundPermissionsAsync();
  return {
    granted: requested.status === Location.PermissionStatus.GRANTED,
    canAskAgain: requested.canAskAgain,
    status: requested.status,
  };
}

/**
 * Mengambil lokasi GPS saat ini dengan penanganan layanan GPS & fallback (Task 01)
 */
export async function getCurrentGpsLocation(): Promise<GpsCoordinates> {
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    throw new Error('Layanan GPS / Lokasi perangkat dalam keadaan mati. Mohon aktifkan GPS Anda.');
  }

  try {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy ?? null,
      altitude: position.coords.altitude ?? null,
      timestamp: position.timestamp,
    };
  } catch (err) {
    // Fallback ke lokasi terakhir yang diketahui jika sinyal GPS indoor lambat
    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown) {
      return {
        latitude: lastKnown.coords.latitude,
        longitude: lastKnown.coords.longitude,
        accuracy: lastKnown.coords.accuracy ?? null,
        altitude: lastKnown.coords.altitude ?? null,
        timestamp: lastKnown.timestamp,
      };
    }
    throw err;
  }
}

/**
 * Mengamati perubahan lokasi secara real-time untuk pembaruan peta & geofencing
 */
export async function watchGpsLocation(
  onUpdate: (coords: GpsCoordinates) => void,
  onError?: (message: string) => void
): Promise<Location.LocationSubscription> {
  return Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 3000,
      distanceInterval: 3,
    },
    (position) => {
      onUpdate({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy ?? null,
        altitude: position.coords.altitude ?? null,
        timestamp: position.timestamp,
      });
    },
    onError
  );
}

/**
 * Task 03A: Reverse Geocoding — Mengubah koordinat GPS menjadi alamat lengkap
 */
export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<FormattedAddress> {
  // 1. Coba API bawaan expo-location pada Android/iOS
  if (Platform.OS !== 'web') {
    try {
      const results = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (results && results.length > 0) {
        const place = results[0];
        const streetParts = [place.street, place.streetNumber || place.name].filter(Boolean);
        const uniqueStreet = Array.from(new Set(streetParts)).join(' ');
        const districtParts = [place.district, place.subregion || place.city].filter(Boolean);
        const cityParts = [place.region, place.postalCode, place.country].filter(Boolean);

        const fullParts = [
          uniqueStreet || place.formattedAddress,
          ...districtParts,
          place.region,
          place.postalCode,
        ].filter(Boolean);

        const fullAddress =
          place.formattedAddress && place.formattedAddress.length > 8
            ? place.formattedAddress
            : Array.from(new Set(fullParts)).join(', ');

        if (fullAddress) {
          return {
            fullAddress,
            streetLine: uniqueStreet || fullAddress,
            districtLine: districtParts.join(', ') || 'Lokasi Terdeteksi',
            cityLine: cityParts.join(', '),
            source: 'expo-location',
          };
        }
      }
    } catch (err) {
      console.warn('[LocationService] reverseGeocodeAsync fallback triggered:', err);
    }
  }

  // 2. Fallback ke OpenStreetMap Nominatim jika geocoder native tidak tersedia / web
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=id`,
      {
        headers: {
          'User-Agent': 'RuangKosApp/1.0',
        },
      }
    );

    if (response.ok) {
      const data = await response.json();
      const addr = data?.address || {};
      const streetLine =
        [addr.road, addr.house_number].filter(Boolean).join(' ') ||
        addr.neighbourhood ||
        addr.suburb ||
        'Area Terdeteksi';
      const districtLine = [addr.suburb || addr.village, addr.city_district || addr.county]
        .filter(Boolean)
        .join(', ');
      const cityLine = [addr.city || addr.town || addr.state, addr.postcode]
        .filter(Boolean)
        .join(', ');

      return {
        fullAddress: data.display_name || `${streetLine}, ${districtLine}, ${cityLine}`,
        streetLine,
        districtLine: districtLine || cityLine,
        cityLine,
        source: 'nominatim',
      };
    }
  } catch (err) {
    console.warn('[LocationService] Nominatim reverse geocode failed:', err);
  }

  // 3. Fallback terakhir berupa koordinat terformat
  return {
    fullAddress: `Koordinat ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
    streetLine: `Lat ${latitude.toFixed(5)}, Lng ${longitude.toFixed(5)}`,
    districtLine: 'Alamat offline (koordinat GPS aktif)',
    cityLine: '',
    source: 'coordinates',
  };
}

/**
 * Menghitung jarak antara dua koordinat GPS dalam satuan meter (Rumus Haversine)
=======
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { LocationAccuracy } from 'expo-location';
import {
  GeoCoordinate,
  GeocodedAddress,
  GeofenceZone,
  LocationPermissionState,
  PowerMode,
} from '../types';

export interface PowerProfileConfig {
  mode: PowerMode;
  label: string;
  shortLabel: string;
  accuracy: LocationAccuracy;
  accuracyLabel: string;
  distanceInterval: number; // meters
  timeInterval: number; // ms
  batteryImpact: string;
  description: string;
}

export const POWER_PROFILES: Record<PowerMode, PowerProfileConfig> = {
  battery_saver: {
    mode: 'battery_saver',
    label: 'Hemat Baterai',
    shortLabel: 'Hemat',
    accuracy: LocationAccuracy.Low,
    accuracyLabel: 'Accuracy.Low (~1 km, Wi-Fi/Cell)',
    distanceInterval: 100,
    timeInterval: 30000,
    batteryImpact: 'Rendah (~2%/jam)',
    description:
      'Meminimalkan chip GPS aktif dengan mengandalkan Wi-Fi/seluler dan pembaruan tiap 100m atau 30 detik.',
  },
  balanced: {
    mode: 'balanced',
    label: 'Seimbang (Rekomendasi)',
    shortLabel: 'Seimbang',
    accuracy: LocationAccuracy.Balanced,
    accuracyLabel: 'Accuracy.Balanced (~100 m)',
    distanceInterval: 25,
    timeInterval: 10000,
    batteryImpact: 'Sedang (~5%/jam)',
    description:
      'Kompromi optimal antara akurasi area kos dan efisiensi daya dengan distanceInterval 25m & timeInterval 10 detik.',
  },
  high_accuracy: {
    mode: 'high_accuracy',
    label: 'Akurasi Tinggi (GPS)',
    shortLabel: 'Tinggi',
    accuracy: LocationAccuracy.High,
    accuracyLabel: 'Accuracy.High (~10 m, GPS Penuh)',
    distanceInterval: 5,
    timeInterval: 3000,
    batteryImpact: 'Tinggi (~12%/jam)',
    description:
      'Mengaktifkan satelit GPS penuh dengan pembaruan cepat tiap 5m/3 detik. Cocok untuk kalibrasi presisi singkat.',
  },
};

export const PRESET_GEOFENCE_ZONES: GeofenceZone[] = [
  {
    id: 'zone-kampus-umm',
    name: 'Area Kampus UMM',
    label: 'Kampus UMM',
    latitude: -7.9214,
    longitude: 112.5975,
    radius: 150,
    addressHint: 'Jl. Raya Tlogomas No.246, Lowokwaru, Kota Malang',
  },
  {
    id: 'zone-ruangkos-melati',
    name: 'Area RuangKos Melati 21',
    label: 'RuangKos Melati 21',
    latitude: -7.9666,
    longitude: 112.6326,
    radius: 150,
    addressHint: 'Jl. Melati No.21, Lowokwaru, Kota Malang',
  },
];

/**
 * Haversine formula: compute distance in meters between two WGS84 coordinates.
>>>>>>> 87d693980c60e8dee832e73a73c8c07fdcd37f79
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
<<<<<<< HEAD
  const R = 6371000; // Radius bumi dalam meter
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

=======
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
>>>>>>> 87d693980c60e8dee832e73a73c8c07fdcd37f79
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
<<<<<<< HEAD
 * Mengevaluasi status geofence terhadap posisi pengguna saat ini (Task 03B)
 */
export function evaluateGeofence(
  userLat: number,
  userLng: number,
  area: GeofenceArea
): { isInside: boolean; distanceMeters: number } {
  const distanceMeters = calculateDistanceMeters(userLat, userLng, area.latitude, area.longitude);
  return {
    isInside: distanceMeters <= area.radiusMeters,
    distanceMeters,
  };
}
=======
 * Step 1: Check foreground GPS permission & hardware service state.
 */
export async function checkGpsStatus(): Promise<{
  permission: LocationPermissionState;
  servicesEnabled: boolean;
}> {
  try {
    const permRes = await Location.getForegroundPermissionsAsync();
    const permission: LocationPermissionState =
      permRes.status === 'granted'
        ? 'granted'
        : permRes.status === 'denied'
          ? 'denied'
          : 'undetermined';

    let servicesEnabled = true;
    if (Platform.OS !== 'web') {
      servicesEnabled = await Location.hasServicesEnabledAsync();
    } else if (typeof navigator !== 'undefined') {
      servicesEnabled = 'geolocation' in navigator;
    }

    return { permission, servicesEnabled };
  } catch {
    return { permission: 'undetermined', servicesEnabled: true };
  }
}

export async function requestGpsPermission(): Promise<LocationPermissionState> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'denied';
  }
}

/**
 * Step 2: Read current GPS coordinates once.
 */
export async function readCurrentGpsPosition(
  powerMode: PowerMode
): Promise<GeoCoordinate | null> {
  const profile = POWER_PROFILES[powerMode];
  try {
    const pos = await Location.getCurrentPositionAsync({
      accuracy: profile.accuracy,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
      altitude: pos.coords.altitude,
      speed: pos.coords.speed,
      timestamp: pos.timestamp || Date.now(),
    };
  } catch (error) {
    console.warn('[Location] Gagal membaca GPS:', error);
    return null;
  }
}

/**
 * Step 2 & 7: Subscribe to battery-efficient position updates.
 * Caller MUST invoke subscription.remove() on cleanup.
 */
export async function subscribeGpsUpdates(
  powerMode: PowerMode,
  onLocation: (coord: GeoCoordinate) => void
): Promise<Location.LocationSubscription | null> {
  const profile = POWER_PROFILES[powerMode];
  try {
    const sub = await Location.watchPositionAsync(
      {
        accuracy: profile.accuracy,
        distanceInterval: profile.distanceInterval,
        timeInterval: profile.timeInterval,
      },
      (pos) => {
        onLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          speed: pos.coords.speed,
          timestamp: pos.timestamp || Date.now(),
        });
      }
    );
    return sub;
  } catch (error) {
    console.warn('[Location] Gagal memulai watchPositionAsync:', error);
    return null;
  }
}

/**
 * Step 5: Reverse Geocoding (coordinates -> readable street address).
 * Uses Expo Location.reverseGeocodeAsync on mobile, with OpenStreetMap Nominatim
 * & local zone fallback for web/offline environments.
 */
export async function reverseGeocodePosition(
  latitude: number,
  longitude: number,
  fallbackZones: GeofenceZone[] = PRESET_GEOFENCE_ZONES
): Promise<GeocodedAddress> {
  // 1. Native Expo reverse geocoder on Android / iOS
  if (Platform.OS !== 'web') {
    try {
      const results = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (results && results.length > 0) {
        const place = results[0];
        const parts = [
          place.street && place.streetNumber
            ? `${place.street} No.${place.streetNumber}`
            : place.street || place.name,
          place.district || place.subregion,
          place.city || place.region,
        ].filter(Boolean);

        return {
          formattedAddress:
            parts.join(', ') || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
          street: place.street || place.name || undefined,
          district: place.district || place.subregion || undefined,
          city: place.city || undefined,
          region: place.region || undefined,
          postalCode: place.postalCode || undefined,
          country: place.country || 'Indonesia',
          source: 'expo_native',
        };
      }
    } catch (err) {
      console.warn('[Location] Native reverseGeocodeAsync fallback:', err);
    }
  }

  // 2. Web / fallback Nominatim reverse geocoding
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=id`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      const addr = json?.address || {};
      const street = addr.road || addr.pedestrian || addr.suburb || json?.name;
      const district = addr.city_district || addr.suburb || addr.village;
      const city = addr.city || addr.town || addr.county || addr.state;
      const parts = [street, district, city].filter(Boolean);

      return {
        formattedAddress:
          parts.length > 0
            ? parts.join(', ')
            : json?.display_name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
        street,
        district,
        city,
        region: addr.state,
        postalCode: addr.postcode,
        country: addr.country || 'Indonesia',
        source: 'nominatim_web',
      };
    }
  } catch {
    // Offline fallback handled below
  }

  // 3. Nearest preset zone offline fallback
  let nearestZone = fallbackZones[0];
  let minDistance = Infinity;
  for (const zone of fallbackZones) {
    const dist = calculateDistanceMeters(latitude, longitude, zone.latitude, zone.longitude);
    if (dist < minDistance) {
      minDistance = dist;
      nearestZone = zone;
    }
  }

  if (nearestZone && minDistance <= 600) {
    return {
      formattedAddress: nearestZone.addressHint,
      street: nearestZone.addressHint.split(',')[0],
      district: 'Lowokwaru',
      city: 'Kota Malang',
      country: 'Indonesia',
      source: 'cached_fallback',
    };
  }

  return {
    formattedAddress: `Sekitar Koordinat ${latitude.toFixed(4)}, ${longitude.toFixed(4)} (Lowokwaru, Kota Malang)`,
    city: 'Kota Malang',
    country: 'Indonesia',
    source: 'cached_fallback',
  };
}

>>>>>>> 87d693980c60e8dee832e73a73c8c07fdcd37f79
