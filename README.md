# Bangkok Air Now

Minimal local website for live Bangkok PM2.5 and air-quality monitoring.

## What it does

- Shows Bangkok on a map with 9 live zones across the city
- Colors each zone by current PM2.5 intensity
- Displays supporting air metrics like PM10, NO2, ozone, SO2, CO, and dust
- Includes a 24-hour PM2.5 trend for central Bangkok
- Refreshes automatically every 5 minutes

## Data source

- Open-Meteo Air Quality API: https://open-meteo.com/en/docs/air-quality-api

This app uses Open-Meteo's current regional air-quality model feed for Bangkok coordinates. It is live internet data, but it is not a district-by-district ground sensor network.

## Run it

If `node` is installed normally:

```powershell
node server.js
```

If you want to use the bundled runtime path available in Codex desktop:

```powershell
& "C:\Users\snowv\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" server.js
```

Then open:

```text
http://127.0.0.1:3000
```
