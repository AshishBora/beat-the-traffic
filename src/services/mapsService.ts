import { Place } from '../types/Place';

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

export interface RouteResponse {
  duration: number;
  pathCoordinates: google.maps.LatLngLiteral[];
}

export const mapsService = {
  /**
   * Get place ID from address string
   */
  async getPlaceId(address: string): Promise<string> {
    const response = await fetch(
      `https://places.googleapis.com/v1/places:searchText?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-FieldMask': 'places.id,places.formattedAddress'
        },
        body: JSON.stringify({
          textQuery: address
        })
      }
    );
    const data = await response.json();
    if (!response.ok || !data.places || data.places.length === 0) {
      throw new Error(`Could not find place for: ${address}`);
    }
    return data.places[0].id;
  },

  /**
   * Calculate route between two locations
   */
  async calculateRoute(origin: string, destination: string): Promise<RouteResponse> {
    const originPlaceId = await this.getPlaceId(origin);
    const destPlaceId = await this.getPlaceId(destination);

    const requestBody = {
      origin: {
        placeId: originPlaceId
      },
      destination: {
        placeId: destPlaceId
      },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      computeAlternativeRoutes: false,
      languageCode: 'en-US',
      units: 'METRIC'
    };

    const response = await fetch(
      `https://routes.googleapis.com/directions/v2:computeRoutes?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-FieldMask': 'routes.duration,routes.polyline.encodedPolyline,routes.legs.duration,routes.legs.polyline.encodedPolyline'
        },
        body: JSON.stringify(requestBody)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Routes API Error Response:', data);
      throw new Error(data.error?.message || 'Failed to calculate route');
    }

    if (!data.routes || data.routes.length === 0) {
      console.error('Routes API Empty Response:', data);
      throw new Error('No route found between the specified locations');
    }

    const route = data.routes[0];
    const durationInSeconds = parseInt(route.duration.replace('s', ''));
    const decodedPath = google.maps.geometry.encoding.decodePath(route.polyline.encodedPolyline);
    const pathCoordinates = decodedPath.map(latLng => ({
      lat: latLng.lat(),
      lng: latLng.lng()
    }));

    return {
      duration: durationInSeconds,
      pathCoordinates
    };
  },

  /**
   * Search for places using Google Places API
   */
  async searchPlaces(input: string): Promise<Place[]> {
    if (!input.trim()) {
      return [];
    }

    try {
      const response = await fetch(
        `https://places.googleapis.com/v1/places:searchText?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location'
          },
          body: JSON.stringify({
            textQuery: input
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || 'Failed to search places');
      }

      return data.places || [];
    } catch (err) {
      console.error('Places API:', err);
      return [];
    }
  }
}; 