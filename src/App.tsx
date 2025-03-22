/**
 * Main application component for the Skip The Traffic app.
 * This component provides a user interface for monitoring traffic conditions between two locations
 * using Google Maps API integration.
 */

import { useState, useEffect, useRef } from 'react';
import { GoogleMap, LoadScript, Polyline, Libraries } from '@react-google-maps/api';
import { Analytics } from '@vercel/analytics/react';
import './App.css';

// Required Google Maps libraries for places and geometry functionality
const libraries: Libraries = ["places", "geometry"];

// Default map container styling
const mapContainerStyle = {
  width: '100%',
  height: '100%'
};

// Default center coordinates (San Francisco)
const center = {
  lat: 37.7749,
  lng: -122.4194
};

// Google Maps API key from environment variables
const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

/**
 * Interface representing a place returned from Google Places API
 */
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
  // State for Google Maps instance
  const [map, setMap] = useState<google.maps.Map | null>(null);
  // State for storing the calculated route coordinates
  const [routePath, setRoutePath] = useState<google.maps.LatLngLiteral[]>([]);
  // State for storing the estimated route duration in seconds
  const [routeDuration, setRouteDuration] = useState<number | null>(null);
  // States for origin and destination input values
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  // State for time threshold in minutes
  const [threshold, setThreshold] = useState(() => {
    const savedThreshold = localStorage.getItem('threshold');
    return savedThreshold ? parseInt(savedThreshold) : 30;
  });
  // Ref to track current threshold value
  const thresholdRef = useRef(threshold);
  // State for tracking if route monitoring is active
  const [isMonitoring, setIsMonitoring] = useState(false);
  // State for storing error messages
  const [error, setError] = useState<string | null>(null);
  // State for storing place search results
  const [searchResults, setSearchResults] = useState<Place[]>([]);
  // States for controlling search results dropdowns visibility
  const [showOriginResults, setShowOriginResults] = useState(false);
  const [showDestinationResults, setShowDestinationResults] = useState(false);
  // State for storing the monitoring interval ID
  const [monitoringInterval, setMonitoringInterval] = useState<number | null>(null);
  // State for tracking remaining seconds until next update
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  // State for testing mode
  const [isTestingMode, setIsTestingMode] = useState(false);
  // Refs for handling click outside search results
  const originRef = useRef<HTMLDivElement>(null);
  const destinationRef = useRef<HTMLDivElement>(null);

  // Get environment variable for showing testing mode
  const showTestingMode = import.meta.env.VITE_SHOW_TESTING_MODE === 'true';

  // Effect to save threshold to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('threshold', threshold.toString());
    thresholdRef.current = threshold;
  }, [threshold]);

  /**
   * Effect hook to handle clicks outside of search result dropdowns
   * Closes the dropdowns when clicking outside their containers
   */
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

  /**
   * Callback function when Google Map instance is loaded
   * @param map - The loaded Google Maps instance
   */
  const onMapLoad = (map: google.maps.Map) => {
    setMap(map);
  };

  /**
   * Calculates and displays the route between origin and destination
   * Uses Google Places API to get place IDs and Routes API to calculate the route
   */
  const calculateRoute = async () => {
    if (!map || !origin || !destination) return;

    try {
      /**
       * Helper function to get place ID from address string
       * @param address - The address to search for
       * @returns Promise resolving to the place ID
       */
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
        if (!response.ok || !data.places || data.places.length === 0) {
          throw new Error(`Could not find place for: ${address}`);
        }
        return data.places[0].id;
      };

      // Get place IDs for both locations
      const originPlaceId = await getPlaceId(origin);
      const destPlaceId = await getPlaceId(destination);

      // Prepare request body for Routes API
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

      // Call Routes API to get route information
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

      // Parse duration string and convert to seconds
      const durationInSeconds = parseInt(route.duration.replace('s', ''));
      setRouteDuration(durationInSeconds);

      // Decode the polyline to get path coordinates
      const decodedPath = google.maps.geometry.encoding.decodePath(route.polyline.encodedPolyline);
      const pathCoordinates = decodedPath.map(latLng => ({
        lat: latLng.lat(),
        lng: latLng.lng()
      }));
      setRoutePath(pathCoordinates);

      // Fit map bounds to show entire route
      if (map) {
        const bounds = new google.maps.LatLngBounds();
        pathCoordinates.forEach(coord => {
          bounds.extend(new google.maps.LatLng(coord.lat, coord.lng));
        });
        map.fitBounds(bounds);
        // Add slight zoom out for better visibility
        const zoom = map.getZoom();
        if (zoom !== undefined) {
          map.setZoom(zoom - 0.2);
        }
      }

      setError(null);
    } catch (err) {
      console.error('Routes API:', err);
      setError(err instanceof Error ? err.message : 'Failed to calculate route. Please check your addresses and try again.');
    }
  };

  /**
   * Searches for places using Google Places API
   * @param input - The search query string
   */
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

  /**
   * Handles changes in origin/destination input fields
   * @param input - The input value
   * @param type - The type of input ('origin' or 'destination')
   */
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

  /**
   * Handles selection of a place from search results
   * @param place - The selected place object
   * @param type - The type of input ('origin' or 'destination')
   */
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

  // // This is creating multiple audio plays and alerts
  // // TODO: Fix this
  // //
  // const notifyUserWithAudio = (message: string) => {
  //   // Play audio first, then show alert
  //   const audio = new Audio('/sounds/notification.mp3');
  //   audio.addEventListener('ended', () => {
  //     alert(message);
  //   }, { once: true });
  //   audio.play().catch(error => {
  //     console.error('Error playing notification sound:', error);
  //     // If audio fails, just show the alert
  //     alert(message);
  //   });
  // };
  
  /**
   * Alert user about good travel time
   * @param duration - Current route duration in seconds
   */
  const notifyGoodTravelTime = (duration: number) => {
    const durationMinutes = Math.round(duration / 60);
    alert(`Good Time to Travel! Current travel time is ${durationMinutes} minutes, which is under your ${thresholdRef.current} minute threshold.`);
  };

  // Process the route duration
  const processRouteDuration = () => {
    // Check if duration is less than threshold
    if (routeDuration && (routeDuration / 60) < thresholdRef.current) {
      stopMonitoring();
      notifyGoodTravelTime(routeDuration);
    }
    else {
      console.log('Travel time still over the threshold. Current travel time is ' + routeDuration + ' seconds.');
    }
  };

  // Stop monitoring
  const stopMonitoring = () => {
    setIsMonitoring(false);
    if (monitoringInterval) {
      clearInterval(monitoringInterval);
      setMonitoringInterval(null);
    }
  };


  /**
   * Toggles the route monitoring state and handles periodic route checks
   */
  const toggleMonitoring = () => {
    // Define polling intervals based on mode
    const polling_interval_sec = isTestingMode ? 5 : 5 * 60; // 10 seconds for testing, 5 minutes for production
    const polling_interval = polling_interval_sec * 1000;
    const max_polls_per_toggle = isTestingMode ? 2 : 12;
    
    if (!isMonitoring) {
      // Start monitoring
      setIsMonitoring(true);
      setRemainingSeconds(polling_interval_sec);

      // Check if we have valid origin/destination
      if (!origin || !destination) {
        setError('Please enter both origin and destination');
        setIsMonitoring(false);
        return;
      }

      // Initial route calculation
      calculateRoute();
      processRouteDuration();

      let polls_completed = 0;

      // Set up periodic route checks every polling_interval_sec
      const intervalId = setInterval(() => {
        polls_completed++;
        calculateRoute();
        processRouteDuration();
        setRemainingSeconds(polling_interval_sec); // Reset countdown
        
        if (polls_completed >= max_polls_per_toggle) {
          // Clear the interval first to prevent any race conditions
          clearInterval(intervalId);
          setMonitoringInterval(null);
          setIsMonitoring(false);
          // Show alert after cleanup
          alert(`Max polls reached. Stopping monitoring.`);
        }
      }, polling_interval);
      setMonitoringInterval(intervalId);

    } else {
      stopMonitoring();
    }
  };

  // Effect to update countdown timer
  useEffect(() => {
    let countdownInterval: number | null = null;
    
    if (isMonitoring && remainingSeconds > 0) {
      countdownInterval = window.setInterval(() => {
        setRemainingSeconds(prev => prev - 1);
      }, 1000);
    }

    return () => {
      if (countdownInterval) {
        clearInterval(countdownInterval);
      }
    };
  }, [isMonitoring, remainingSeconds]);

  return (
    <div className="App">
      <h1 className="heading">Skip The Traffic!</h1>
      <p className="subheading">Get an alert when the ETA is under your threshold.</p>
      <div className="container">
        <div className="input-container">
          {/* Origin input with search results dropdown */}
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

          {/* Destination input with search results dropdown */}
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

          {/* Time threshold input */}
          <div className="threshold-container">
            <div className="threshold-header">
              <label>Time Threshold</label>
              <div className="threshold-value">{threshold} min</div>
            </div>
            <div className="threshold-slider-container">
              <input
                type="range"
                className="threshold-slider"
                value={threshold}
                onChange={(e) => {
                  const newValue = Number(e.target.value);
                  setThreshold(newValue);
                  console.log('New threshold value:', newValue);
                }}
                min="1"
                max="120"
                step="1"
              />
              <div className="threshold-labels">
                <span>1 min</span>
                <span>120 min</span>
              </div>
            </div>
          </div>

          {/* Monitoring control button */}
          <div className="monitor-button-container">
            <button
              className={`monitor-button ${isMonitoring ? 'active' : ''}`}
              onClick={toggleMonitoring}
              disabled={!origin || !destination}
            >
              {isMonitoring ? `STOP MONITORING (${remainingSeconds}s)` : 'START MONITORING'}
            </button>
          </div>

          {/* Testing mode toggle - only shown in development */}
          {showTestingMode && (
            <div className="testing-mode-container">
              <label className="testing-mode-toggle">
                <div className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={isTestingMode}
                    onChange={(e) => setIsTestingMode(e.target.checked)}
                  />
                  <span className="toggle-slider"></span>
                </div>
                <div className="toggle-label">
                  <span>Testing Mode</span>
                  <small>(10s interval, 2 polls)</small>
                </div>
              </label>
            </div>
          )}
        </div>

        <div className="output-container">
          {/* Error message display */}
          {error && <div className="error-message">{error}</div>}

          {/* Estimated time display */}
          {routeDuration && (
            <div className="eta-display">
              <h2>ETA: {routeDuration ? `${Math.round(routeDuration / 60)} minutes` : 'Calculating...'}</h2>
            </div>
          )}

          {/* Google Maps component */}
          <LoadScript
            googleMapsApiKey={apiKey}
            libraries={libraries}
            onError={(error: Error) => {
              console.error('Google Maps Load Error:', error);
              setError('Failed to load Google Maps. Please check your API key and try again.');
            }}
          >
            <div className="map-container">
              <GoogleMap
                mapContainerStyle={mapContainerStyle}
                center={center}
                zoom={10}
                onLoad={onMapLoad}
              >
                {/* Route polyline */}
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
            </div>
          </LoadScript>

        </div>
      </div>
      <Analytics />
    </div>
  );
}

export default App; 