import { GeofenceArea, GpsCoordinates } from '../services/locationService';

export interface KosMapViewProps {
  userLocation: GpsCoordinates | null;
  geofenceArea: GeofenceArea;
  isInsideGeofence: boolean;
  distanceMeters: number | null;
  addressLabel?: string;
}
