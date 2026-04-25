const state = {
  map: null,
  markers: [],
  payload: null,
  refreshTimer: null
};

const elements = {
  refreshButton: document.getElementById("refreshButton"),
  updatedAt: document.getElementById("updatedAt"),
  cityPm25: document.getElementById("cityPm25"),
  cityStatus: document.getElementById("cityStatus"),
  cityUsAqi: document.getElementById("cityUsAqi"),
  dayShift: document.getElementById("dayShift"),
  pm10Value: document.getElementById("pm10Value"),
  no2Value: document.getElementById("no2Value"),
  ozoneValue: document.getElementById("ozoneValue"),
  so2Value: document.getElementById("so2Value"),
  coValue: document.getElementById("coValue"),
  dustValue: document.getElementById("dustValue"),
  worstZone: document.getElementById("worstZone"),
  cleanestZone: document.getElementById("cleanestZone"),
  zoneCount: document.getElementById("zoneCount"),
  feedType: document.getElementById("feedType"),
  sourceLink: document.getElementById("sourceLink"),
  zonesList: document.getElementById("zonesList"),
  trendChart: document.getElementById("trendChart")
};

function formatNumber(value, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : "--";
}

function formatCompact(value) {
  return Number.isFinite(value) ? Math.round(value).toString() : "--";
}

function relativeTime(isoString) {
  const timestamp = new Date(isoString).getTime();
  const deltaMinutes = Math.round((Date.now() - timestamp) / 60000);

  if (deltaMinutes <= 1) return "Updated just now";
  if (deltaMinutes < 60) return `Updated ${deltaMinutes} min ago`;

  const deltaHours = Math.round(deltaMinutes / 60);
  return `Updated ${deltaHours} hr ago`;
}

function createStatusChip(status) {
  return `<span class="status-chip" style="background:${status.accent}; color:${status.color};">${status.label}</span>`;
}

function buildPopup(zone) {
  return `
    <div class="map-popup">
      <h3>${zone.name}</h3>
      <p>${createStatusChip(zone.status)}</p>
      <p><strong>PM2.5:</strong> ${formatNumber(zone.pm25)} ug/m3</p>
      <p><strong>PM10:</strong> ${formatNumber(zone.pm10)} ug/m3</p>
      <p><strong>U.S. AQI:</strong> ${formatCompact(zone.usAqi)}</p>
      <p><strong>NO2:</strong> ${formatNumber(zone.no2)} ug/m3</p>
      <p><strong>Ozone:</strong> ${formatNumber(zone.ozone)} ug/m3</p>
    </div>
  `;
}

function initMap() {
  if (state.map) return;

  state.map = L.map("map", {
    zoomControl: false,
    minZoom: 10,
    maxZoom: 14,
    dragging: true
  }).setView([13.7563, 100.5018], 11);

  L.control
    .zoom({
      position: "topright"
    })
    .addTo(state.map);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(state.map);
}

function renderMap(zones) {
  initMap();

  state.markers.forEach((marker) => marker.remove());
  state.markers = [];

  const bounds = [];

  zones.forEach((zone) => {
    const pm25 = Number.isFinite(zone.pm25) ? zone.pm25 : 0;
    const radius = 1800 + Math.min(pm25, 120) * 75;

    const marker = L.circle([zone.latitude, zone.longitude], {
      radius,
      color: zone.status.color,
      fillColor: zone.status.color,
      fillOpacity: 0.3,
      weight: 2
    })
      .bindPopup(buildPopup(zone))
      .addTo(state.map);

    const label = L.marker([zone.latitude, zone.longitude], {
      icon: L.divIcon({
        className: "zone-badge",
        html: `<div style="background:${zone.status.color}; color:#fff; border-radius:999px; padding:8px 12px; font-weight:700; font-family:'Space Grotesk', sans-serif; box-shadow:0 10px 26px rgba(0,0,0,0.16);">${zone.name}<span style="display:block; font-size:0.78rem; opacity:0.9;">${formatNumber(zone.pm25)} ug/m3</span></div>`
      })
    }).addTo(state.map);

    label.on("click", () => marker.openPopup());
    state.markers.push(marker, label);
    bounds.push([zone.latitude, zone.longitude]);
  });

  if (bounds.length) {
    state.map.fitBounds(bounds, {
      padding: [32, 32]
    });
  }
}

function renderZonesList(zones) {
  const sorted = [...zones].sort((left, right) => (right.pm25 || 0) - (left.pm25 || 0));

  elements.zonesList.innerHTML = sorted
    .map(
      (zone) => `
        <article class="zone-card">
          <div>
            <div class="zone-name">${zone.name}</div>
            <div class="zone-meta">
              ${zone.status.label} | AQI ${formatCompact(zone.usAqi)} | Ozone ${formatNumber(zone.ozone)}
            </div>
          </div>
          <div class="zone-value" style="color:${zone.status.color};">
            ${formatNumber(zone.pm25)}
            <div class="zone-meta">PM2.5 ug/m3</div>
          </div>
        </article>
      `
    )
    .join("");
}

function renderTrend(trend) {
  const svg = elements.trendChart;
  const width = 640;
  const height = 220;
  const padding = 24;
  const values = trend.map((point) => point.pm25).filter(Number.isFinite);

  if (!values.length) {
    svg.innerHTML = "";
    return;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1);

  const points = trend
    .map((point, index) => {
      const x = padding + (index / Math.max(trend.length - 1, 1)) * (width - padding * 2);
      const y =
        height -
        padding -
        (((point.pm25 ?? min) - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const areaPoints = `24,196 ${points} 616,196`;
  const last = trend[trend.length - 1];

  svg.innerHTML = `
    <defs>
      <linearGradient id="chartArea" x1="0%" x2="0%" y1="0%" y2="100%">
        <stop offset="0%" stop-color="rgba(15,118,110,0.34)" />
        <stop offset="100%" stop-color="rgba(15,118,110,0.03)" />
      </linearGradient>
    </defs>
    <line x1="24" x2="616" y1="196" y2="196" stroke="rgba(103,114,129,0.25)" stroke-width="1" />
    <polyline fill="url(#chartArea)" stroke="none" points="${areaPoints}" />
    <polyline fill="none" stroke="#0f766e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" points="${points}" />
    <circle cx="${padding + ((trend.length - 1) / Math.max(trend.length - 1, 1)) * (width - padding * 2)}" cy="${
      height - padding - (((last.pm25 ?? min) - min) / range) * (height - padding * 2)
    }" r="6" fill="#0f766e" />
    <text x="24" y="28" fill="#677281" font-size="12">${formatNumber(max)} ug/m3 peak</text>
    <text x="24" y="210" fill="#677281" font-size="12">${formatNumber(min)} ug/m3 low</text>
    <text x="510" y="28" fill="#1f2933" font-size="12">Now: ${formatNumber(last.pm25)} ug/m3</text>
  `;
}

function renderSummary(payload) {
  const { summary, source } = payload;

  elements.updatedAt.textContent = `${relativeTime(payload.updatedAt)} | ${new Date(
    payload.updatedAt
  ).toLocaleString("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short"
  })} Bangkok time`;

  elements.cityPm25.textContent = formatNumber(summary.cityPm25);
  elements.cityStatus.textContent = summary.cityStatus.label;
  elements.cityStatus.style.color = summary.cityStatus.color;
  elements.cityUsAqi.textContent = formatCompact(summary.cityUsAqi);
  elements.dayShift.textContent =
    Number.isFinite(summary.change24h) && summary.change24h !== null
      ? `${summary.change24h > 0 ? "+" : ""}${summary.change24h.toFixed(1)} ug/m3`
      : "--";

  elements.pm10Value.textContent = formatNumber(summary.pollutants.pm10);
  elements.no2Value.textContent = formatNumber(summary.pollutants.no2);
  elements.ozoneValue.textContent = formatNumber(summary.pollutants.ozone);
  elements.so2Value.textContent = formatNumber(summary.pollutants.so2);
  elements.coValue.textContent = formatNumber(summary.pollutants.carbonMonoxide);
  elements.dustValue.textContent = formatNumber(summary.pollutants.dust);

  elements.worstZone.textContent = summary.worstZone
    ? `${summary.worstZone.name} | ${formatNumber(summary.worstZone.pm25)} ug/m3`
    : "--";
  elements.cleanestZone.textContent = summary.cleanestZone
    ? `${summary.cleanestZone.name} | ${formatNumber(summary.cleanestZone.pm25)} ug/m3`
    : "--";
  elements.zoneCount.textContent = `${summary.zoneCount} zones`;
  elements.feedType.textContent = source.type;
  elements.sourceLink.href = source.website;
  elements.sourceLink.textContent = source.name;
}

function render(payload) {
  state.payload = payload;
  renderSummary(payload);
  renderMap(payload.zones);
  renderZonesList(payload.zones);
  renderTrend(payload.trend);
}

function showZonesLoading() {
  elements.zonesList.innerHTML = '<div class="loading-state">Loading Bangkok live zones...</div>';
}

function showError(message) {
  elements.updatedAt.textContent = message;
  elements.zonesList.innerHTML = `<div class="error-state">${message}</div>`;
  elements.trendChart.innerHTML = "";
}

async function loadData() {
  elements.refreshButton.disabled = true;
  showZonesLoading();

  try {
    const response = await fetch("/api/air-quality", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Live feed request failed.");
    }
    const payload = await response.json();
    render(payload);
  } catch (error) {
    showError("Unable to fetch live Bangkok air data right now.");
    console.error(error);
  } finally {
    elements.refreshButton.disabled = false;
  }
}

elements.refreshButton.addEventListener("click", () => {
  loadData();
});

loadData();
state.refreshTimer = window.setInterval(loadData, 5 * 60 * 1000);
