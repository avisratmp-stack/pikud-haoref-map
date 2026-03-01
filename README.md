# 🚨 Pikud HaOref - Live Alert Map

Real-time visualization of Home Front Command (פיקוד העורף) alerts on an interactive Israeli map.

## Features

- **Live polling** — fetches alerts from Pikud HaOref API every 2 seconds
- **Interactive map** — Leaflet.js with dark theme, animated alert markers
- **Alert sidebar** — scrollable list of recent alerts with timestamps
- **Color-coded categories** — rockets, earthquakes, aircraft intrusion, etc.
- **Alert banner** — full-width flash notification for new alerts
- **Sound alert** — audio tone when new alerts arrive
- **Test mode** — press `T` to inject simulated alerts for development

## Quick Start

```bash
npm install
npm start
```

Then open **http://localhost:3400** in your browser.

## Architecture

- `server.js` — Express proxy server that bypasses CORS when fetching from oref.org.il
- `public/index.html` — Main page layout
- `public/app.js` — Polling logic, map rendering, alert management
- `public/areas.js` — Hebrew area names → lat/lng coordinate mapping (~250 areas)
- `public/style.css` — Dark-themed responsive UI

## Test Mode

Press **T** on your keyboard to inject random test alerts and see the map in action.
