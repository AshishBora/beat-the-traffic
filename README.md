# Beat The Traffic

A web application that monitors real-time traffic conditions between two locations and alerts you when the estimated time of arrival (ETA) falls below your specified threshold.

## Features

- Google Maps integration for location selection with autocomplete
- Real-time traffic monitoring
- Browser notifications when ETA falls below threshold
- Interactive map display with route visualization
- Responsive design

## Prerequisites

- Node.js (v14 or higher)
- npm (v6 or higher)
- Google Maps API key with the following APIs enabled:
  - Places API
  - Directions API
  - Maps JavaScript API

## Setup

1. Clone the repository:
```bash
git clone <repository-url>
cd beat-the-traffic
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file in the root directory and add your Google Maps API key:
```
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
```

4. Start the development server:
```bash
npm run dev
```

5. Open your browser and navigate to `http://localhost:5173`

## Usage

1. Enter your starting location in the first input field
2. Enter your destination in the second input field
3. Set your desired ETA threshold in minutes
4. Click "Start Monitoring" to begin tracking the route
5. Allow browser notifications when prompted
6. The app will monitor the route and notify you when the ETA falls below your threshold

## Development

- Built with React + TypeScript + Vite
- Uses Google Maps JavaScript API for maps and location services
- Implements browser notifications for alerts
- Styled with CSS modules

## License

MIT 