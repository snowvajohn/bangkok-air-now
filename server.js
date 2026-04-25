const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const HOST = "127.0.0.1";
const env = typeof process !== "undefined" && process && process.env ? process.env : {};
const PORT = Number(env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");

const BANGKOK_ZONES = [
  { id: "nw", name: "Northwest", latitude: 13.834, longitude: 100.392 },
  { id: "n", name: "North", latitude: 13.849, longitude: 100.548 },
  { id: "ne", name: "Northeast", latitude: 13.836, longitude: 100.71 },
  { id: "w", name: "West", latitude: 13.741, longitude: 100.379 },
  { id: "c", name: "Central", latitude: 13.7563, longitude: 100.5018 },
  { id: "e", name: "East", latitude: 13.735, longitude: 100.653 },
  { id: "sw", name: "Southwest", latitude: 13.64, longitude: 100.39 },
  { id: "s", name: "South", latitude: 13.658, longitude: 100.532 },
  { id: "se", name: "Southeast", latitude: 13.675, longitude: 100.701 }
];

const CITY_CENTER = { latitude: 13.7563, longitude: 100.5018 };
const CACHE_TTL_MS = 4 * 60 * 1000;
const cache = new Map();

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function avg(values) {
  const filtered = values.filter((value) => Number.isFinite(value));
  if (!filtered.length) return null;
  return filtered.reduce((sum, value) => sum + value, 0) / filtered.length;
}

function classifyPm25(pm25) {
  if (!Number.isFinite(pm25)) {
    return { label: "Unavailable", color: "#9aa3b2", accent: "#d7dde7" };
  }
  if (pm25 <= 12) {
    return { label: "Clean", color: "#1f8f63", accent: "#ccefe1" };
  }
  if (pm25 <= 35.4) {
    return { label: "Elevated", color: "#d59f1a", accent: "#f7e6b2" };
  }
  if (pm25 <= 55.4) {
    return { label: "Heavy", color: "#dd6b20", accent: "#ffd3b1" };
  }
  if (pm25 <= 150.4) {
    return { label: "Very Heavy", color: "#c2410c", accent: "#ffc9c2" };
  }
  return { label: "Severe", color: "#9f1239", accent: "#f5bfd0" };
}

function formatZone(zone, current) {
  const pm25 = current.pm2_5 ?? null;
  const status = classifyPm25(pm25);
  return {
    id: zone.id,
    name: zone.name,
    latitude: zone.latitude,
    longitude: zone.longitude,
    pm25,
    pm10: current.pm10 ?? null,
    usAqi: current.us_aqi ?? null,
    euAqi: current.european_aqi ?? null,
    no2: current.nitrogen_dioxide ?? null,
    ozone: current.ozone ?? null,
    so2: current.sulphur_dioxide ?? null,
    carbonMonoxide: current.carbon_monoxide ?? null,
    dust: current.dust ?? null,
    aerosolOpticalDepth: current.aerosol_optical_depth ?? null,
    uvIndex: current.uv_index ?? null,
    status
  };
}

function summarize(zones, cityCurrent, trend) {
  const pm25Values = zones.map((zone) => zone.pm25).filter(Number.isFinite);
  const sorted = [...zones]
    .filter((zone) => Number.isFinite(zone.pm25))
    .sort((left, right) => right.pm25 - left.pm25);

  const worst = sorted[0] || null;
  const cleanest = sorted[sorted.length - 1] || null;
  const cityPm25 = cityCurrent.pm2_5 ?? avg(pm25Values);
  const cityStatus = classifyPm25(cityPm25);
  const delta =
    trend.length >= 2 &&
    Number.isFinite(trend[trend.length - 1].pm25) &&
    Number.isFinite(trend[0].pm25)
      ? trend[trend.length - 1].pm25 - trend[0].pm25
      : null;

  return {
    cityPm25,
    cityStatus,
    zoneCount: zones.length,
    worstZone: worst,
    cleanestZone: cleanest,
    averagePm25: avg(pm25Values),
    averageUsAqi: avg(zones.map((zone) => zone.usAqi)),
    cityUsAqi: cityCurrent.us_aqi ?? null,
    cityEuAqi: cityCurrent.european_aqi ?? null,
    change24h: delta,
    pollutants: {
      pm10: cityCurrent.pm10 ?? null,
      no2: cityCurrent.nitrogen_dioxide ?? null,
      ozone: cityCurrent.ozone ?? null,
      so2: cityCurrent.sulphur_dioxide ?? null,
      carbonMonoxide: cityCurrent.carbon_monoxide ?? null,
      dust: cityCurrent.dust ?? null,
      aerosolOpticalDepth: cityCurrent.aerosol_optical_depth ?? null,
      uvIndex: cityCurrent.uv_index ?? null
    }
  };
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Bangkok-Air-Now/1.0" }
  });

  if (!response.ok) {
    throw new Error(`Upstream request failed with ${response.status}`);
  }

  return response.json();
}

async function getAirQualityPayload() {
  const cached = cache.get("air-quality");
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.value;
  }

  const latitudes = BANGKOK_ZONES.map((zone) => zone.latitude).join(",");
  const longitudes = BANGKOK_ZONES.map((zone) => zone.longitude).join(",");
  const currentFields = [
    "pm2_5",
    "pm10",
    "us_aqi",
    "european_aqi",
    "nitrogen_dioxide",
    "ozone",
    "sulphur_dioxide",
    "carbon_monoxide",
    "dust",
    "aerosol_optical_depth",
    "uv_index"
  ].join(",");

  const zonesUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  zonesUrl.searchParams.set("latitude", latitudes);
  zonesUrl.searchParams.set("longitude", longitudes);
  zonesUrl.searchParams.set("current", currentFields);
  zonesUrl.searchParams.set("timezone", "Asia/Bangkok");

  const trendUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  trendUrl.searchParams.set("latitude", String(CITY_CENTER.latitude));
  trendUrl.searchParams.set("longitude", String(CITY_CENTER.longitude));
  trendUrl.searchParams.set(
    "current",
    "pm2_5,pm10,us_aqi,european_aqi,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide,dust,aerosol_optical_depth,uv_index"
  );
  trendUrl.searchParams.set("hourly", "pm2_5,pm10,us_aqi");
  trendUrl.searchParams.set("past_hours", "24");
  trendUrl.searchParams.set("forecast_hours", "0");
  trendUrl.searchParams.set("timezone", "Asia/Bangkok");

  const [zonesResponse, trendResponse] = await Promise.all([
    fetchJson(zonesUrl.toString()),
    fetchJson(trendUrl.toString())
  ]);

  const locations = Array.isArray(zonesResponse) ? zonesResponse : [zonesResponse];
  const zones = BANGKOK_ZONES.map((zone, index) =>
    formatZone(zone, locations[index]?.current || {})
  );

  const hourly = trendResponse.hourly || {};
  const trend = (hourly.time || []).map((time, index) => ({
    time,
    pm25: hourly.pm2_5?.[index] ?? null,
    pm10: hourly.pm10?.[index] ?? null,
    usAqi: hourly.us_aqi?.[index] ?? null
  }));

  const payload = {
    source: {
      name: "Open-Meteo Air Quality API",
      website: "https://open-meteo.com/en/docs/air-quality-api",
      type: "current regional air-quality model"
    },
    updatedAt: new Date().toISOString(),
    city: {
      name: "Bangkok, Thailand",
      latitude: CITY_CENTER.latitude,
      longitude: CITY_CENTER.longitude,
      current: trendResponse.current || {}
    },
    zones,
    summary: summarize(zones, trendResponse.current || {}, trend),
    trend
  };

  cache.set("air-quality", {
    timestamp: Date.now(),
    value: payload
  });

  return payload;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function serveFile(response, filePath) {
  const resolvedPath = path.join(PUBLIC_DIR, filePath === "/" ? "index.html" : filePath);
  const normalizedPath = path.normalize(resolvedPath);

  if (!normalizedPath.startsWith(PUBLIC_DIR)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  fs.readFile(normalizedPath, (error, data) => {
    if (error) {
      sendJson(response, 404, { error: "Not found" });
      return;
    }

    const extension = path.extname(normalizedPath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
      "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=3600"
    });
    response.end(data);
  });
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);

  if (requestUrl.pathname === "/api/air-quality") {
    try {
      const payload = await getAirQualityPayload();
      sendJson(response, 200, payload);
    } catch (error) {
      sendJson(response, 502, {
        error: "Unable to load live air-quality data right now.",
        detail: error.message
      });
    }
    return;
  }

  if (requestUrl.pathname === "/api/health") {
    sendJson(response, 200, { ok: true, port: PORT });
    return;
  }

  serveFile(response, requestUrl.pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`Bangkok Air Now running at http://${HOST}:${PORT}`);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Set PORT to another value and retry.`);
    return;
  }

  console.error(error);
});
