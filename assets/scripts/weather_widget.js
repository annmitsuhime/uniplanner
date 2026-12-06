(function () {
    const win = window.parent;
    const doc = win.document;
    const REFRESH_MS = 10 * 60 * 1000;

    // Original, reference-inspired soft-gradient weather glyphs (96 × 96).
    // Static trusted SVG only. API values are never interpolated into markup.
    const DEFS = `<defs>
        <linearGradient id="weather-icon-cloud-fill" x1="0%" y1="0%" x2="0%" y2="100%" gradientUnits="objectBoundingBox">
            <stop offset="0" stop-color="#b5ddff"/>
            <stop offset="0.48" stop-color="#89c9f5"/>
            <stop offset="1" stop-color="#52c4ed"/>
        </linearGradient>
        <linearGradient id="weather-icon-cloud-edge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0" stop-color="#f1f3ff"/>
            <stop offset="0.55" stop-color="#b6defb"/>
            <stop offset="1" stop-color="#63c9f2"/>
        </linearGradient>
        <linearGradient id="weather-icon-sun-fill" x1="0%" y1="0%" x2="25%" y2="100%">
            <stop offset="0" stop-color="#ffdc87"/>
            <stop offset="1" stop-color="#ff855f"/>
        </linearGradient>
        <linearGradient id="weather-icon-rain-fill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0" stop-color="#b7e5ff"/>
            <stop offset="1" stop-color="#53c5f5"/>
        </linearGradient>
    </defs>`;
    const CLOUD = `<g stroke-linejoin="round">
        <path d="M24 70 C12 70 7 62 7 53 C7 43 15 35 25 35 C28 22 37 15 49 15 C61 15 71 23 74 34 C84 34 90 42 90 52 C90 63 82 70 71 70 Z"
            fill="url(#weather-icon-cloud-fill)" stroke="url(#weather-icon-cloud-edge)" stroke-width="2.8"/>
        <path d="M11 49 C13 41 21 38 29 38 C31 26 40 19 49 19 C58 19 65 24 68 31"
            fill="none" stroke="#eff6ff" stroke-opacity=".57" stroke-width="2.5" stroke-linecap="round"/>
    </g>`;
    const SUN = `<g>
        <path d="M48 7V16 M48 80V89 M7 48H16 M80 48H89 M19 19L25 25 M71 71L77 77 M19 77L25 71 M71 25L77 19"
            fill="none" stroke="#ffae68" stroke-width="3.8" stroke-linecap="round"/>
        <circle cx="48" cy="48" r="24" fill="url(#weather-icon-sun-fill)" stroke="#ffc17b" stroke-width="1.7"/>
        <path d="M30 41 A19 19 0 0 1 49 29" fill="none" stroke="#fff0bb" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>
    </g>`;
    const MOON = `<g fill="url(#weather-icon-sun-fill)">
        <path d="M52 13 C71 16 84 32 84 51 C84 72 67 86 47 86 C32 86 20 79 13 67 C33 72 52 60 58 42 C62 31 60 21 52 13 Z" stroke="#ffc17b" stroke-width="1.5"/>
        <path d="M24 14L27 21L35 22L29 27L30 35L24 31L17 35L19 27L13 22L21 21Z M11 40L14 45L20 46L15 50L16 56L11 53L6 56L7 50L2 46L8 45Z"/>
    </g>`;
    const scaled = (shape, x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale})">${shape}</g>`;
    const DROP = `<path d="M0 -7 C-2 -3 -5 0 -5 3 A5 5 0 0 0 5 3 C5 0 2 -3 0 -7Z" fill="url(#weather-icon-rain-fill)"/>`;
    const drops = xs => xs.map(x => `<g transform="translate(${x} 78)">${DROP}</g>`).join("");
    const FLAKE = `<path d="M0 -7V7 M-6.1 -3.5L6.1 3.5 M-6.1 3.5L6.1 -3.5" stroke="#b6e6ff" stroke-width="2.1" stroke-linecap="round" fill="none"/>`;
    const flakes = xs => xs.map(x => `<g transform="translate(${x} 79)">${FLAKE}</g>`).join("");
    const PRECIP_CLOUD = scaled(CLOUD, 0, -6, 1);
    const BOLT = `<path d="M49 65 L38 79 H47 L43 91 L60 74 H50 L55 65 Z" fill="url(#weather-icon-sun-fill)" stroke="#ffbd77" stroke-width=".7"/>`;
    const wrap = shape => DEFS + `<g stroke="none" fill="none">${shape}</g>`;
    const ICONS = Object.fromEntries(Object.entries({
        clear: SUN,
        night: MOON,
        partlyCloudy: scaled(SUN, 35, 1, .61) + scaled(CLOUD, 0, 18, .99),
        partlyCloudyNight: scaled(MOON, 38, 0, .60) + scaled(CLOUD, 0, 18, .99),
        cloudy: scaled(CLOUD, 14, -3, .87) + scaled(CLOUD, 0, 15, .95),
        drizzle: PRECIP_CLOUD + drops([48]),
        rain: PRECIP_CLOUD + drops([36, 61]),
        heavyRain: PRECIP_CLOUD + drops([25, 48, 71]),
        freezingRain: PRECIP_CLOUD + drops([35]) + flakes([62]),
        thunder: PRECIP_CLOUD + BOLT + drops([26, 72]),
        lightSnow: PRECIP_CLOUD + flakes([48]),
        snow: PRECIP_CLOUD + flakes([34, 62]),
        heavySnow: PRECIP_CLOUD + flakes([25, 48, 71]),
        fog: scaled(CLOUD, 0, -8, 1) + '<path d="M25 71H72 M18 78H79 M31 85H65" fill="none" stroke="#7dcff4" stroke-width="3" stroke-linecap="round"/>',
        unknown: '<circle cx="48" cy="48" r="24" fill="none" stroke="#7a9db7" stroke-width="3" stroke-dasharray="3 8" stroke-linecap="round"/>'
    }).map(([key, shape]) => [key, wrap(shape)]));

    function getWeather(code, isDay) {
        if (code === 0) return isDay ? ["Clear sky", "clear"] : ["Clear night", "night"];
        if (code === 1 || code === 2) return [code === 1 ? "Mostly clear" : "Partly cloudy", isDay ? "partlyCloudy" : "partlyCloudyNight"];
        if (code === 3) return ["Overcast", "cloudy"];
        if ([45, 48].includes(code)) return ["Fog", "fog"];
        if ([51, 53, 55].includes(code)) return ["Drizzle", "drizzle"];
        if ([56, 57, 66, 67].includes(code)) return ["Freezing rain", "freezingRain"];
        if ([61, 80].includes(code)) return ["Light rain", "drizzle"];
        if ([63, 81].includes(code)) return ["Rain", "rain"];
        if ([65, 82].includes(code)) return ["Heavy rain", "heavyRain"];
        if ([71, 77, 85].includes(code)) return ["Light snow", "lightSnow"];
        if (code === 73) return ["Snow", "snow"];
        if ([75, 86].includes(code)) return ["Heavy snow", "heavySnow"];
        if ([95, 96, 99].includes(code)) return ["Thunderstorm", "thunder"];
        return ["Unknown weather", "unknown"];
    }

    function initialize() {
        const root = doc.getElementById("landing-weather-widget");
        const icon = doc.getElementById("weather-widget-icon");
        const temperature = doc.getElementById("weather-widget-temperature");
        const condition = doc.getElementById("weather-widget-condition");
        const retry = doc.getElementById("weather-widget-retry");
        const source = doc.getElementById("weather-widget-source");
        if (!root || !icon || !temperature || !condition || !retry || !source) return false;
        if (root.dataset.weatherBound === "true") return true;
        root.dataset.weatherBound = "true";

        let coordinates = null;
        let busy = false;

        function showError(text) {
            icon.innerHTML = ICONS.unknown;
            temperature.textContent = "--°";
            condition.textContent = text;
            retry.hidden = false;
            source.hidden = true;
        }

        function locate() {
            return new Promise((resolve, reject) => {
                if (!win.isSecureContext || !win.navigator.geolocation) {
                    reject(new Error("Location unavailable"));
                    return;
                }
                win.navigator.geolocation.getCurrentPosition(
                    ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
                    error => reject(new Error(error.code === 1 ? "Location blocked" : "Location unavailable")),
                    { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
                );
            });
        }

        async function updateWeather(refreshLocation = false) {
            if (busy || !root.isConnected) return;
            busy = true;
            retry.hidden = true;
            try {
                if (!coordinates || refreshLocation) {
                    condition.textContent = "Locating...";
                    try {
                        coordinates = await locate();
                    } catch (error) {
                        coordinates = null;
                        showError(error.message);
                        return;
                    }
                }
                if (!root.isConnected) return;

                const url = new URL("https://api.open-meteo.com/v1/forecast");
                // Round to about 1 km; weather does not need exact GPS coordinates.
                url.search = new URLSearchParams({
                    latitude: coordinates.latitude.toFixed(2),
                    longitude: coordinates.longitude.toFixed(2),
                    current: "temperature_2m,weather_code,is_day",
                    temperature_unit: "celsius",
                    timezone: "auto",
                    forecast_days: "1"
                }).toString();

                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 12000);
                let data;
                try {
                    const response = await win.fetch(url.toString(), { signal: controller.signal });
                    if (!response.ok) throw new Error("Weather request failed");
                    data = await response.json();
                } finally {
                    clearTimeout(timeout);
                }

                const current = data.current;
                if (!current || !Number.isFinite(current.temperature_2m) || !Number.isInteger(current.weather_code)) {
                    throw new Error("Invalid weather response");
                }
                if (!root.isConnected) return;
                const [label, shape] = getWeather(
                    current.weather_code,
                    current.is_day === 1
                );

                const nextTemperature =
                    `${Math.round(current.temperature_2m)}°C`;

                const changed =
                    temperature.textContent !== nextTemperature ||
                    condition.textContent !== label ||
                    icon.dataset.weatherShape !== shape;

                const reduceMotion = win.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                ).matches;

                // 1. Fade out the previous weather state
                if (changed && !reduceMotion) {
                    root.classList.add("weather-widget--resolving");

                    await new Promise(resolve => setTimeout(resolve, 180));
                }

                if (!root.isConnected) return;

                // 2. Update the weather data
                icon.innerHTML = ICONS[shape];
                icon.dataset.weatherShape = shape;

                temperature.textContent = nextTemperature;
                condition.textContent = label;
                source.hidden = false;

                // 3. Reveal the new weather state
                root.classList.remove("weather-widget--resolving");
            } catch (error) {
                if (root.isConnected) showError("Weather unavailable");
                console.warn("Weather widget:", error);
            } finally {
                busy = false;
            }
        }

        retry.addEventListener("click", () => updateWeather(true));
        updateWeather(true);
        const refreshTimer = win.setInterval(() => {
            if (!root.isConnected) {
                win.clearInterval(refreshTimer);
            } else if (coordinates) {
                updateWeather();
            }
        }, REFRESH_MS);
        return true;
    }

    if (!initialize()) {
        let attempts = 0;
        const timer = setInterval(() => {
            if (initialize() || ++attempts >= 50) clearInterval(timer);
        }, 100);
    }
})();
