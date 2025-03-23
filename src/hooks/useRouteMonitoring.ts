import { useState, useRef, useEffect } from 'react';
import { mapsService } from '../services/mapsService';

interface UseRouteMonitoringProps {
  origin: string;
  destination: string;
  threshold: number;
  polling_interval_sec: number;
  max_polls_per_toggle: number;
  onErrorCallback: (error: string | null) => void;
  onGoodTravelTimeCallback: (duration: number, threshold: number) => void;
  onTimeoutCallback: () => void;
}

export const useRouteMonitoring = ({
  origin,
  destination,
  threshold,
  polling_interval_sec,
  max_polls_per_toggle,
  onErrorCallback,
  onGoodTravelTimeCallback,
  onTimeoutCallback
}: UseRouteMonitoringProps) => {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [monitoringEndTime, setMonitoringEndTime] = useState<string | null>(null);
  const [routeDuration, setRouteDuration] = useState<number | null>(null);
  const [routePath, setRoutePath] = useState<google.maps.LatLngLiteral[]>([]);
  const thresholdRef = useRef(threshold);
  const pollsCompletedRef = useRef(0);
  const monitoringIntervalIdRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);

  const stopPolling = () => {
    console.log('Stopping polling...');
    pollsCompletedRef.current = 0;

    console.log('Current monitoringIntervalIdRef: ', monitoringIntervalIdRef.current);
    if (!monitoringIntervalIdRef.current) {
      console.log('No polling to stop.');
      return;
    }
    console.log('Will clear interval with ID: ', monitoringIntervalIdRef.current);
    clearInterval(monitoringIntervalIdRef.current);
    console.log('Cleared interval with ID: ', monitoringIntervalIdRef.current);
    monitoringIntervalIdRef.current = null;
    console.log('New value of monitoringIntervalIdRef: ', monitoringIntervalIdRef.current);
  }

  const stopMonitoringAndHandleGoodTravelTime = (duration: number, threshold: number) => {
    setIsMonitoring(false);
    stopPolling();
    onGoodTravelTimeCallback(duration, threshold);
  }

  const stopMonitoringAndHandleTimeout = () => {
    setIsMonitoring(false);
    stopPolling();
    onTimeoutCallback();
  }

  const calculateRoute = async () => {
    if (!origin || !destination) return;
    try {
      const { duration, pathCoordinates } = await mapsService.calculateRoute(origin, destination);
      setRouteDuration(duration);
      setRoutePath(pathCoordinates);
      onErrorCallback(null);
    } catch (err) {
      console.error('Routes API:', err);
      onErrorCallback(err instanceof Error ? err.message : 'Failed to calculate route. Please check your addresses and try again.');
    }
  };

  const startMonitoring = () => {
    console.log('Starting monitoring...');

    // Check if origin and destination are valid
    if (!origin || !destination) {
      console.log('Invalid origin or destination');
      onErrorCallback('Please enter both origin and destination');
      setIsMonitoring(false);
      console.log('Stopped monitoring.');
      return;
    }

    // Calculate the route duration for the first time and get the ETA
    // If ETA is under the threshold, stop monitoring and handle the good travel time
    // Otherwise, set the monitoring interval to check the route every polling_interval_sec
    console.log('Checking route duration for the first time...');
    calculateRoute();
    console.log('Route duration: ', routeDuration, ' seconds');
    if (routeDuration && (routeDuration / 60) < threshold) {
      console.log('Good travel time detected. ETA: ', routeDuration/60, ' min. Threshold: ', threshold);
      console.log('Stopping monitoring...');
      stopMonitoringAndHandleGoodTravelTime(routeDuration, thresholdRef.current);
      return;
    }

    // We will monitor for 2 hours. Show this in the UI.
    const endTime = new Date();
    endTime.setHours(endTime.getHours() + 2);
    setMonitoringEndTime(endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

    // Make sure to stop any polling that might be happening
    console.log('Stopping any ongoing polling...');
    stopPolling();

    // Start polling for the route every polling_interval_sec
    const polling_interval = polling_interval_sec * 1000;
    const intervalId = setInterval(() => {
      calculateRoute();
      if (routeDuration && (routeDuration / 60) < threshold) {
        stopMonitoringAndHandleGoodTravelTime(routeDuration, thresholdRef.current);
        return;
      }

      pollsCompletedRef.current++;
      if (pollsCompletedRef.current >= max_polls_per_toggle) {
        stopMonitoringAndHandleTimeout();
        return;
      }
    }, polling_interval);
    console.log('Started polling every ', polling_interval_sec, ' seconds. Polling intervalID: ', intervalId);
    console.log('Copying intervalID: ', intervalId, ' to monitoringIntervalId for persistence. We will use this to stop the polling later.');
    console.log('current monitoringIntervalId: ', monitoringIntervalIdRef.current);
    monitoringIntervalIdRef.current = intervalId;
    console.log('Copied intervalID: ', intervalId, ' to monitoringIntervalId. Now monitoringIntervalId: ', monitoringIntervalIdRef.current);
  }

  const toggleMonitoring = () => {
    if (!isMonitoring) {
      setIsMonitoring(true);
      startMonitoring();
    } else {
      setIsMonitoring(false);
      stopPolling();
      setMonitoringEndTime(null);
    }
  };

  return {
    isMonitoring,
    monitoringEndTime,
    routeDuration,
    routePath,
    toggleMonitoring,
    calculateRoute,
  };
}; 