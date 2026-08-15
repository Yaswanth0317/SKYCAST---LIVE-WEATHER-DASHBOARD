(() => {
  "use strict";

  // IMPORTANT: Replace this with your own OpenWeather API key.
  const API_KEY = "YOUR_OPENWEATHER_API_KEY";
  const API_BASE = "https://api.openweathermap.org/data/2.5";

  const $ = (id) => document.getElementById(id);

  function setStatus(message = "", isError = false) {
    const el = $("status");
    el.textContent = message;
    el.className = isError ? "status error" : "status";
  }

  function formatTime(epoch, timezoneOffset = 0) {
    if (!epoch) return "--";
    const date = new Date((epoch + timezoneOffset) * 1000);
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "UTC"
    });
  }

  function formatDate(epoch, timezoneOffset = 0) {
    if (!epoch) return "--";
    const date = new Date((epoch + timezoneOffset) * 1000);
    return date.toLocaleDateString([], {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC"
    });
  }

  function apiUrl(endpoint, params) {
    const query = new URLSearchParams({
      ...params,
      appid: API_KEY
    });
    return `${API_BASE}/${endpoint}?${query}`;
  }

  async function fetchJson(url) {
    const response = await fetch(url);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || `Request failed (${response.status})`);
    }
    return data;
  }

  function resetValues() {
    ["humidity", "pressure", "feelsLike", "visibility",
     "coValue", "so2Value", "o3Value", "no2Value",
     "sunriseTime", "sunsetTime"].forEach(id => $(id).textContent = "--");
    $("forecastContainer").innerHTML = '<p class="empty">Forecast unavailable.</p>';
    $("todayTempContainer").innerHTML = '<p class="empty">Hourly forecast unavailable.</p>';
  }

  function renderCurrent(data) {
    const offset = data.timezone || 0;

    $("cityName").textContent = `${data.name}, ${data.sys?.country || ""}`.trim();
    $("cityTemp").textContent = Math.round(data.main.temp);
    $("skyDesc").textContent = data.weather?.[0]?.description || "--";

    $("humidity").textContent = data.main.humidity;
    $("pressure").textContent = data.main.pressure;
    $("feelsLike").textContent = Math.round(data.main.feels_like);
    $("visibility").textContent = data.visibility
      ? (data.visibility / 1000).toFixed(1)
      : "--";

    $("date").textContent = formatDate(data.dt, offset);
    $("time").textContent = formatTime(data.dt, offset);
    $("sunriseTime").textContent = formatTime(data.sys?.sunrise, offset);
    $("sunsetTime").textContent = formatTime(data.sys?.sunset, offset);
  }

  function renderAirQuality(data) {
    const c = data.list?.[0]?.components || {};
    $("coValue").textContent = c.co ?? "--";
    $("so2Value").textContent = c.so2 ?? "--";
    $("o3Value").textContent = c.o3 ?? "--";
    $("no2Value").textContent = c.no2 ?? "--";

    const index = data.list?.[0]?.main?.aqi;
    const labels = {
      1: "Good",
      2: "Fair",
      3: "Moderate",
      4: "Poor",
      5: "Very Poor"
    };
    $("aqiLabel").textContent = index
      ? `Overall AQI: ${index} — ${labels[index] || "Unknown"}`
      : "AQI unavailable.";
  }

  function iconUrl(icon) {
    return icon
      ? `https://openweathermap.org/img/wn/${icon}@2x.png`
      : "./assets/cloud.png";
  }

  function renderForecast(data) {
    const byDate = {};

    for (const item of data.list || []) {
      const date = item.dt_txt.split(" ")[0];
      if (!byDate[date]) byDate[date] = item;
    }

    const days = Object.entries(byDate).slice(0, 5);

    $("forecastContainer").innerHTML = days.map(([date, item]) => {
      const day = new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: "short" });
      return `
        <div class="forecast-row">
          <img src="${iconUrl(item.weather?.[0]?.icon)}" alt="">
          <div>
            <strong>${Math.round(item.main.temp)}°C</strong>
            <small>${item.weather?.[0]?.main || ""}</small>
          </div>
          <small>${day}</small>
        </div>
      `;
    }).join("");
  }

  function renderHourly(data) {
    const items = (data.list || []).slice(0, 6);

    $("todayTempContainer").innerHTML = items.map(item => {
      const time = new Date(item.dt * 1000).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });

      return `
        <div class="hour-card">
          <small>${time}</small>
          <img src="${iconUrl(item.weather?.[0]?.icon)}" alt="${item.weather?.[0]?.description || "weather"}">
          <strong>${Math.round(item.main.temp)}°C</strong>
        </div>
      `;
    }).join("");
  }

  async function loadCity(city) {
    const cleanCity = city.trim();
    if (!cleanCity) {
      setStatus("Please enter a city name.", true);
      return;
    }

    if (!API_KEY || API_KEY === "YOUR_OPENWEATHER_API_KEY") {
      setStatus("Add your OpenWeather API key in app.js before searching.", true);
      return;
    }

    setStatus("Loading weather data...");
    $("cityName").textContent = "Loading...";
    resetValues();

    try {
      const current = await fetchJson(
        apiUrl("weather", { q: cleanCity, units: "metric" })
      );

      renderCurrent(current);

      const { lat, lon } = current.coord;

      const [forecast, air] = await Promise.all([
        fetchJson(apiUrl("forecast", { lat, lon, units: "metric" })),
        fetchJson(apiUrl("air_pollution", { lat, lon }))
      ]);

      renderForecast(forecast);
      renderHourly(forecast);
      renderAirQuality(air);

      localStorage.setItem("skycastLastCity", current.name);
      setStatus(`Updated just now • ${current.name}`);
    } catch (error) {
      console.error(error);
      $("cityName").textContent = "Unable to load";
      setStatus(error.message || "Could not fetch weather data.", true);
    }
  }

  $("searchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    loadCity($("cityInput").value);
  });

  const lastCity = localStorage.getItem("skycastLastCity");
  if (lastCity) {
    $("cityInput").value = lastCity;
  }
})();
