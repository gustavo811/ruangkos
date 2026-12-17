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
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Radius bumi dalam meter
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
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
