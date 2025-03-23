/**
 * Main application component for the Skip The Traffic app.
 * This component provides a user interface for monitoring traffic conditions between two locations
 * using Google Maps API integration.
 */

import { useState, useEffect, useRef } from 'react';
import { GoogleMap, LoadScript, Polyline, Libraries } from '@react-google-maps/api';
import { Analytics } from '@vercel/analytics/react';
import { mapsService } from './services/mapsService';
import { useRouteMonitoring } from './hooks/useRouteMonitoring';
import { Place } from './types/Place';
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

function App() {
  // State for Google Maps instance
  const [map, setMap] = useState<google.maps.Map | null>(null);
  // States for origin and destination input values
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  // State for time threshold in minutes
  const [threshold, setThreshold] = useState(() => {
    const savedThreshold = localStorage.getItem('threshold');
    return savedThreshold ? parseInt(savedThreshold) : 30;
  });
  // State for storing place search results
  const [searchResults, setSearchResults] = useState<Place[]>([]);
  // States for controlling search results dropdowns visibility
  const [showOriginResults, setShowOriginResults] = useState(false);
  const [showDestinationResults, setShowDestinationResults] = useState(false);
  // State for testing mode
  const [isTestingMode, setIsTestingMode] = useState(false);
  // State for error message
  const [error, setError] = useState<string | null>(null);
  // Refs for handling click outside search results
  const originRef = useRef<HTMLDivElement>(null);
  const destinationRef = useRef<HTMLDivElement>(null);

  // Get environment variable for showing testing mode
  const isDebugModeEnabled = import.meta.env.VITE_SHOW_TESTING_MODE === 'true';

  // Disable console logging in production
  if (!isDebugModeEnabled) {
    if (!window.console) window.console = {} as Console;
    const methods = ["log", "debug", "warn", "info"] as const;
    for (const method of methods) {
      (console[method] as unknown) = () => {};
    }
  }

  // Function to play notification sound
  const playNotificationSound = () => {
    const audio = new Audio('/sounds/notification.mp3');
    audio.play().catch(error => {
      console.error('Error playing notification sound:', error);
    });
  };

  // Effect to save threshold to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('threshold', threshold.toString());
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
   * Handles changes in origin/destination input fields
   * @param input - The input value
   * @param type - The type of input ('origin' or 'destination')
   */
  const handleInputChange = async (input: string, type: 'origin' | 'destination') => {
    if (type === 'origin') {
      setOrigin(input);
      setShowOriginResults(true);
    } else {
      setDestination(input);
      setShowDestinationResults(true);
    }
    const results = await mapsService.searchPlaces(input);
    setSearchResults(results);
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
    if (origin && destination) {
      setError(null);
      calculateRoute();
    }
  };

  const notifyWithSoundAndAlertMessage = (message: string) => {
    playNotificationSound();
    // Delay the alert by 1000ms to ensure sound plays first
    setTimeout(() => {
      alert(message);
    }, 1000);
  }

  const notifyTimeout = () => {
    notifyWithSoundAndAlertMessage('Monitoring timed out. Please start monitoring again.');
  }

  const notifyGoodTravelTime = (duration: number, threshold: number) => {
    const durationMinutes = Math.round(duration / 60);
    const message = `Good Time to Travel! Current travel time is ${durationMinutes} minutes, which is under your ${threshold} minute threshold.`;
    notifyWithSoundAndAlertMessage(message);
  };

  const polling_interval_sec = isTestingMode ? 5 : 5 * 60;
  const max_polls_per_toggle = isTestingMode ? 2 : 24;

  const {
    isMonitoring,
    monitoringEndTime,
    routeDuration,
    routePath,
    toggleMonitoring,
    calculateRoute
  } = useRouteMonitoring({
    origin,
    destination,
    threshold,
    polling_interval_sec,
    max_polls_per_toggle,
    onErrorCallback: setError,
    onGoodTravelTimeCallback: notifyGoodTravelTime,
    onTimeoutCallback: notifyTimeout
  });

  // Effect to fit map bounds when route path changes
  useEffect(() => {
    if (map && routePath.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      routePath.forEach(coord => {
        bounds.extend(new google.maps.LatLng(coord.lat, coord.lng));
      });
      map.fitBounds(bounds);
      // Add slight zoom out for better visibility
      const zoom = map.getZoom();
      if (zoom !== undefined) {
        map.setZoom(zoom - 0.2);
      }
    }
  }, [map, routePath]);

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
              // disabled={!origin || !destination}
            >
              {isMonitoring ? 'STOP MONITORING' : 'START MONITORING'}
            </button>
            {isMonitoring && monitoringEndTime && (
              <div className="monitoring-end-time">
                Will monitor till {monitoringEndTime}
              </div>
            )}
          </div>

          {/* Testing mode toggle - only shown in development */}
          {isDebugModeEnabled && (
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
                  <small>(5s interval, 2 polls)</small>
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