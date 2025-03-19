import { useState, useEffect, useRef } from 'react';
import { GoogleMap, LoadScript, Polyline, Libraries } from '@react-google-maps/api';
import './App.css';

const libraries: Libraries = ["places", "geometry"];

const mapContainerStyle = {
  width: '100%',
  height: '400px'
};

const center = {
  lat: 37.7749,
  lng: -122.4194
};

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

interface Place {
  displayName: {
    text: string;
  };
  formattedAddress: string;
  location: {
    latitude: number;
    longitude: number;
  };
}

function App() {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [routePath, setRoutePath] = useState<google.maps.LatLngLiteral[]>([]);
  const [routeDuration, setRouteDuration] = useState<number | null>(null);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [threshold, setThreshold] = useState(30);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Place[]>([]);
  const [showOriginResults, setShowOriginResults] = useState(false);
  const [showDestinationResults, setShowDestinationResults] = useState(false);
  const originRef = useRef<HTMLDivElement>(null);
  const destinationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (originRef.current && !originRef.current.contains(event.target as Node)) {
        setShowOriginResults(false);
      }
      if (destinationRef.current && !destinationRef.current.contains(event.target as Node)) {
        setShowDestinationResults(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const onMapLoad = (map: google.maps.Map) => {
    setMap(map);
  };

  const calculateRoute = async () => {
    if (!map || !origin || !destination) return;

    try {
      // First, let's try to get the place IDs for both locations
      const getPlaceId = async (address: string) => {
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
        console.log(`Places API Response for ${address}:`, data);
        if (!response.ok || !data.places || data.places.length === 0) {
          throw new Error(`Could not find place for: ${address}`);
        }
        return data.places[0].id;
      };

      const originPlaceId = await getPlaceId(origin);
      const destPlaceId = await getPlaceId(destination);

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

      console.log('Routes API Request:', {
        url: `https://routes.googleapis.com/directions/v2:computeRoutes?key=${apiKey}`,
        body: requestBody
      });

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
      console.log('Routes API Response:', data);
      
      if (!response.ok) {
        console.error('Routes API Error Response:', data);
        throw new Error(data.error?.message || 'Failed to calculate route');
      }

      if (!data.routes || data.routes.length === 0) {
        console.error('Routes API Empty Response:', data);
        throw new Error('No route found between the specified locations');
      }

      const route = data.routes[0];
      
      // Parse duration string (e.g., "872s") and convert to seconds
      const durationInSeconds = parseInt(route.duration.replace('s', ''));
      setRouteDuration(durationInSeconds);

      // Decode the polyline to get the path coordinates
      const decodedPath = google.maps.geometry.encoding.decodePath(route.polyline.encodedPolyline);
      const pathCoordinates = decodedPath.map(latLng => ({
        lat: latLng.lat(),
        lng: latLng.lng()
      }));
      setRoutePath(pathCoordinates);
      setError(null);
    } catch (err) {
      console.error('Routes API:', err);
      setError(err instanceof Error ? err.message : 'Failed to calculate route. Please check your addresses and try again.');
    }
  };

  const searchPlaces = async (input: string) => {
    if (!input.trim()) {
      setSearchResults([]);
      return;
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

      setSearchResults(data.places || []);
    } catch (err) {
      console.error('Places API:', err);
      setSearchResults([]);
    }
  };

  const handleInputChange = (input: string, type: 'origin' | 'destination') => {
    if (type === 'origin') {
      setOrigin(input);
      setShowOriginResults(true);
    } else {
      setDestination(input);
      setShowDestinationResults(true);
    }
    searchPlaces(input);
  };

  const handlePlaceSelect = (place: Place, type: 'origin' | 'destination') => {
    if (type === 'origin') {
      setOrigin(place.formattedAddress);
      setShowOriginResults(false);
    } else {
      setDestination(place.formattedAddress);
      setShowDestinationResults(false);
    }
    calculateRoute();
  };

  const toggleMonitoring = () => {
    if (!isMonitoring) {
      // Start monitoring
      setIsMonitoring(true);
      // Here you would typically start your monitoring logic
    } else {
      // Stop monitoring
      setIsMonitoring(false);
      // Here you would typically stop your monitoring logic
    }
  };

  return (
    <div className="App">
      <div className="container">
        <h1>Beat The Traffic</h1>
        
        <div className="input-container">
          <div className="location-input-container" ref={originRef}>
            <input
              type="text"
              className="location-input"
              placeholder="Enter origin"
              value={origin}
              onChange={(e) => handleInputChange(e.target.value, 'origin')}
            />
            {showOriginResults && searchResults.length > 0 && (
              <div className="search-results">
                {searchResults.map((place, index) => (
                  <div
                    key={index}
                    className="search-result-item"
                    onClick={() => handlePlaceSelect(place, 'origin')}
                  >
                    {place.displayName.text} - {place.formattedAddress}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="location-input-container" ref={destinationRef}>
            <input
              type="text"
              className="location-input"
              placeholder="Enter destination"
              value={destination}
              onChange={(e) => handleInputChange(e.target.value, 'destination')}
            />
            {showDestinationResults && searchResults.length > 0 && (
              <div className="search-results">
                {searchResults.map((place, index) => (
                  <div
                    key={index}
                    className="search-result-item"
                    onClick={() => handlePlaceSelect(place, 'destination')}
                  >
                    {place.displayName.text} - {place.formattedAddress}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="threshold-container">
            <label>
              Time Threshold (minutes):
              <input
                type="number"
                className="threshold-input"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                min="1"
              />
            </label>
          </div>

          <button
            className={`monitor-button ${isMonitoring ? 'active' : ''}`}
            onClick={toggleMonitoring}
            disabled={!origin || !destination}
          >
            {isMonitoring ? 'Stop Monitoring' : 'Start Monitoring'}
          </button>
        </div>

        {error && <div className="error-message">{error}</div>}

        <LoadScript
          googleMapsApiKey={apiKey}
          libraries={libraries}
          onError={(error: Error) => {
            console.error('Google Maps Load Error:', error);
            setError('Failed to load Google Maps. Please check your API key and try again.');
          }}
        >
          <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={center}
            zoom={10}
            onLoad={onMapLoad}
          >
            {routePath.length > 0 && (
              <Polyline
                path={routePath}
                options={{
                  strokeColor: '#2196F3',
                  strokeWeight: 8,
                  strokeOpacity: 0.8
                }}
              />
            )}
          </GoogleMap>
        </LoadScript>

        {routeDuration && (
          <div className="eta-display">
            <h2>Estimated Time: {routeDuration ? `${Math.round(routeDuration / 60)} minutes` : 'Calculating...'}</h2>
          </div>
        )}
      </div>
    </div>
  );
}

export default App; 