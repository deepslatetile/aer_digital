const WEATHER_API_BASE = '/admin/api/get/weather';

document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('icaoCode').addEventListener('keypress', function (e) {
        if ( e.key === 'Enter' ) {
            fetchWeather();
        }
    });

    document.getElementById('multiStationsInput').addEventListener('keypress', function (e) {
        if ( e.key === 'Enter' ) {
            fetchMultipleStationsData();
        }
    });
});

function setICAO(code) {
    document.getElementById('icaoCode').value = code.toUpperCase();
    fetchWeather();
}

async function fetchWeather() {
    const icaoCode = document.getElementById('icaoCode').value.trim().toUpperCase();

    if ( !icaoCode ) {
        showAlert('Please enter an ICAO code', 'error');
        return;
    }

    if ( icaoCode.length !== 4 ) {
        showAlert('ICAO code must be 4 characters', 'error');
        return;
    }

    showLoading(true);

    try {
        const response = await fetch(`${WEATHER_API_BASE}/${icaoCode}`);

        if ( !response.ok ) {
            const errorData = await response.json();
            throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        if ( data.results === 0 ) {
            showAlert(`No weather data found for ${icaoCode}`, 'warning');
            displayEmptyState();
            return;
        }

        displayWeatherData(data.data, data.cache_info);
        showAlert(`Weather data loaded for ${icaoCode}${data.cache_info.from_cache ? ' (from cache)' : ''}`, 'success');

    } catch ( error ) {
        console.error('Weather fetch error:', error);
        showAlert(`Error loading weather data: ${error.message}`, 'error');
        displayEmptyState();
    } finally {
        showLoading(false);
    }
}

async function fetchMultipleStationsData() {
    const stationsInput = document.getElementById('multiStationsInput').value.trim().toUpperCase();

    if ( !stationsInput ) {
        showAlert('Please enter ICAO codes', 'error');
        return;
    }

    const stations = stationsInput.split(',').map(s => s.trim()).filter(s => s.length === 4);

    if ( stations.length === 0 ) {
        showAlert('No valid ICAO codes found', 'error');
        return;
    }

    if ( stations.length > 10 ) {
        showAlert('Maximum 10 stations allowed', 'warning');
        stations.splice(10);
    }

    showLoading(true);

    try {
        const stationsParam = stations.join(',');
        const response = await fetch(`${WEATHER_API_BASE}/multiple?stations=${stationsParam}`);

        if ( !response.ok ) {
            const errorData = await response.json();
            throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        if ( data.results === 0 ) {
            showAlert('No weather data found for the specified stations', 'warning');
            return;
        }

        displayWeatherData(data.data, data.cache_info);

        const cacheInfo = data.cache_info;
        const cacheMessage = cacheInfo ?
            ` (${cacheInfo.from_cache} from cache, ${cacheInfo.from_api} from API)` : '';

        showAlert(`Loaded data for ${data.results} station(s)${cacheMessage}`, 'success');

    } catch ( error ) {
        console.error('Multiple stations error:', error);
        showAlert(`Error loading weather data: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}

function displayWeatherData(weatherData, cacheInfo = null) {
    const weatherCards = document.getElementById('weatherCards');
    const emptyState = document.getElementById('emptyState');

    if ( !weatherData || weatherData.length === 0 ) {
        displayEmptyState();
        return;
    }

    weatherCards.innerHTML = '';
    emptyState.style.display = 'none';
    weatherCards.style.display = 'grid';

    weatherData.forEach(station => {
        const stationCacheInfo = station.cache_info || cacheInfo;
        const card = createWeatherCard(station, stationCacheInfo);
        weatherCards.appendChild(card);
    });
}

function createWeatherCard(station, cacheInfo = null) {
    const card = document.createElement('div');
    card.className = 'weather-card card';

    const observationTime = new Date(station.observed).toLocaleString();
    const temperature = station.temperature ? `${station.temperature.celsius}°C` : 'N/A';
    const dewPoint = station.dewpoint ? `${station.dewpoint.celsius}°C` : 'N/A';
    const wind = station.wind ? `${station.wind.degrees}° at ${station.wind.speed_kts} kt` : 'N/A';
    const visibility = station.visibility ? `${station.visibility.meters_text} m` : 'N/A';
    const altimeter = station.barometer ? `${station.barometer.hpa} hPa` : 'N/A';

    card.innerHTML = `
        <div class="weather-header flex-between mb-2" style="border-bottom: 1px solid var(--border); padding-bottom: 0.5rem;">
            <div class="station-info">
                <h3 class="text-lg fw-600">${station.icao}</h3>
                <p class="station-location text-sm text-secondary">${station.station?.name || 'Unknown Location'}</p>
                <p class="station-location text-sm text-secondary">Observed: ${observationTime}</p>
                ${cacheInfo && cacheInfo.from_cache ? `
                    <div class="cache-indicator inline-flex gap-1" style="background: var(--bg-input); color: var(--text-secondary); border-radius: 9999px; font-size: 0.7rem; padding: 0.15rem 0.5rem; margin-top: 0.3rem;">
                        <i class="fas fa-database"></i>
                        Cached (${Math.round(cacheInfo.cache_duration / 60)} min)
                    </div>
                ` : ''}
            </div>
            <div class="flight-category badge ${station.flight_category ? getFlightCategoryClass(station.flight_category) : 'badge-info'}">
                ${station.flight_category || 'UNKN'}
            </div>
        </div>

        <div class="weather-details grid grid-2 gap-1" style="margin-bottom: 0.8rem;">
            <div class="weather-item">
                <span class="weather-label text-xs text-muted uppercase">Temperature</span>
                <span class="weather-value text-sm fw-500">${temperature}</span>
            </div>
            <div class="weather-item">
                <span class="weather-label text-xs text-muted uppercase">Dew Point</span>
                <span class="weather-value text-sm fw-500">${dewPoint}</span>
            </div>
            <div class="weather-item">
                <span class="weather-label text-xs text-muted uppercase">Wind</span>
                <span class="weather-value text-sm fw-500">${wind}</span>
            </div>
            <div class="weather-item">
                <span class="weather-label text-xs text-muted uppercase">Visibility</span>
                <span class="weather-value text-sm fw-500">${visibility}</span>
            </div>
            <div class="weather-item">
                <span class="weather-label text-xs text-muted uppercase">Altimeter</span>
                <span class="weather-value text-sm fw-500">${altimeter}</span>
            </div>
        </div>

        ${station.conditions && station.conditions.length > 0 ? `
        <div class="weather-item mb-1">
            <span class="weather-label text-xs text-muted uppercase">Conditions</span>
            <span class="weather-value text-sm fw-500">${station.conditions.map(cond => cond.text).join(', ')}</span>
        </div>
        ` : ''}

        ${station.clouds && station.clouds.length > 0 ? `
        <div class="weather-item mb-1">
            <span class="weather-label text-xs text-muted uppercase">Clouds</span>
            <span class="weather-value text-sm fw-500">${station.clouds.map(cloud => `${cloud.text} at ${cloud.feet} ft`).join(', ')}</span>
        </div>
        ` : ''}

        ${station.raw_text ? `
        <div class="weather-raw" style="background: var(--bg-input); border-radius: var(--radius-sm); padding: 0.8rem; border: 1px solid var(--border); margin-top: 0.5rem;">
            <p class="raw-metar text-sm text-secondary" style="font-family: monospace; word-break: break-all; margin: 0;">${station.raw_text}</p>
        </div>
        ` : ''}
    `;

    return card;
}

function getFlightCategoryClass(category) {
    const map = {
        'VFR': 'badge-success',
        'MVFR': 'badge-info',
        'IFR': 'badge-warning',
        'LIFR': 'badge-danger'
    };
    return map[category] || 'badge-info';
}

function showLoading(show) {
    const loadingSpinner = document.getElementById('loadingSpinner');
    const weatherCards = document.getElementById('weatherCards');

    if ( show ) {
        loadingSpinner.style.display = 'block';
        weatherCards.style.display = 'none';
    } else {
        loadingSpinner.style.display = 'none';
        weatherCards.style.display = 'grid';
    }
}

function displayEmptyState() {
    const emptyState = document.getElementById('emptyState');
    const weatherCards = document.getElementById('weatherCards');

    emptyState.style.display = 'block';
    weatherCards.style.display = 'none';
}

function showAlert(message, type) {
    const alert = document.getElementById('alertMessage');
    alert.textContent = message;
    alert.className = `alert alert-${type === 'success' ? 'success' : type === 'error' ? 'error' : 'warning'}`;
    alert.style.display = 'block';

    setTimeout(() => {
        alert.style.display = 'none';
    }, 5000);
}

function fetchMultipleStations() {
    document.getElementById('multiStationModal').style.display = 'flex';
}

function closeMultiStationModal() {
    document.getElementById('multiStationModal').style.display = 'none';
}

function showCacheManagement() {
    document.getElementById('cacheModal').style.display = 'flex';
}

function closeCacheModal() {
    document.getElementById('cacheModal').style.display = 'none';
}

async function getCacheStatus() {
    try {
        const response = await fetch('/admin/api/weather/cache/status');

        if ( !response.ok ) {
            if ( response.status === 403 ) {
                throw new Error('Access denied. Please check your admin permissions.');
            }
            const errorData = await response.json();
            throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        displayCacheStatus(data.cache_status);

    } catch ( error ) {
        console.error('Cache status error:', error);
        showAlert(`Error getting cache status: ${error.message}`, 'error');

        const cacheStatusElement = document.getElementById('cacheStatus');
        cacheStatusElement.innerHTML = `
            <div class="cache-error text-center text-muted">
                <i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
                <p>${error.message}</p>
            </div>
        `;
    }
}

async function clearWeatherCache() {
    if ( !confirm('Are you sure you want to clear the weather cache? This will remove all cached weather data.') ) {
        return;
    }

    try {
        const response = await fetch('/admin/api/weather/cache/clear', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( !response.ok ) {
            if ( response.status === 403 ) {
                throw new Error('Access denied. Please check your admin permissions.');
            }
            const errorData = await response.json();
            throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        showAlert(data.message, 'success');

        getCacheStatus();

    } catch ( error ) {
        console.error('Clear cache error:', error);
        showAlert(`Error clearing cache: ${error.message}`, 'error');
    }
}

function displayCacheStatus(cacheStatus) {
    const cacheStatusElement = document.getElementById('cacheStatus');

    if ( !cacheStatus ) {
        cacheStatusElement.innerHTML = `
            <div class="cache-error text-center text-muted">
                <i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
                <p>Unable to load cache status</p>
            </div>
        `;
        return;
    }

    const utilizationPercent = Math.round((
                                              cacheStatus.total_entries / cacheStatus.max_entries
                                          ) * 100);

    cacheStatusElement.innerHTML = `
        <div class="cache-stats">
            <div class="cache-stat-row grid grid-3 gap-1" style="margin-bottom: 0.5rem;">
                <div class="cache-stat card text-center" style="padding: 0.5rem;">
                    <span class="stat-label text-xs text-muted uppercase">Total Entries</span>
                    <span class="stat-value text-lg fw-600">${cacheStatus.total_entries}</span>
                </div>
                <div class="cache-stat card text-center" style="padding: 0.5rem;">
                    <span class="stat-label text-xs text-muted uppercase">Active Entries</span>
                    <span class="stat-value text-lg fw-600">${cacheStatus.active_entries}</span>
                </div>
                <div class="cache-stat card text-center" style="padding: 0.5rem;">
                    <span class="stat-label text-xs text-muted uppercase">Expired Entries</span>
                    <span class="stat-value text-lg fw-600">${cacheStatus.expired_entries}</span>
                </div>
            </div>

            <div class="cache-stat-row grid grid-3 gap-1">
                <div class="cache-stat card text-center" style="padding: 0.5rem;">
                    <span class="stat-label text-xs text-muted uppercase">Max Capacity</span>
                    <span class="stat-value text-lg fw-600">${cacheStatus.max_entries}</span>
                </div>
                <div class="cache-stat card text-center" style="padding: 0.5rem;">
                    <span class="stat-label text-xs text-muted uppercase">Utilization</span>
                    <span class="stat-value text-lg fw-600 ${utilizationPercent > 80 ? 'text-warning' : ''}">${utilizationPercent}%</span>
                </div>
                <div class="cache-stat card text-center" style="padding: 0.5rem;">
                    <span class="stat-label text-xs text-muted uppercase">Cache Duration</span>
                    <span class="stat-value text-lg fw-600">${cacheStatus.cache_duration_minutes} min</span>
                </div>
            </div>

            ${cacheStatus.oldest_entries && cacheStatus.oldest_entries.length > 0 ? `
            <div class="cache-entries-section mt-2">
                <h4 class="text-sm fw-600 mb-1">Oldest Entries</h4>
                <div class="cache-entries-list flex flex-column gap-1">
                    ${cacheStatus.oldest_entries.map(entry => `
                        <div class="cache-entry flex-between" style="padding: 0.3rem 0.6rem; background: var(--bg-card); border-radius: var(--radius-sm); border: 1px solid var(--border); font-size: 0.85rem;">
                            <span class="entry-icao text fw-500">${entry.icao}</span>
                            <span class="entry-time text-muted text-sm">${new Date(entry.created_at * 1000).toLocaleString()}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
            ` : ''}

            ${cacheStatus.newest_entries && cacheStatus.newest_entries.length > 0 ? `
            <div class="cache-entries-section mt-2">
                <h4 class="text-sm fw-600 mb-1">Newest Entries</h4>
                <div class="cache-entries-list flex flex-column gap-1">
                    ${cacheStatus.newest_entries.map(entry => `
                        <div class="cache-entry flex-between" style="padding: 0.3rem 0.6rem; background: var(--bg-card); border-radius: var(--radius-sm); border: 1px solid var(--border); font-size: 0.85rem;">
                            <span class="entry-icao text fw-500">${entry.icao}</span>
                            <span class="entry-time text-muted text-sm">${new Date(entry.created_at * 1000).toLocaleString()}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
            ` : ''}

            <div class="cache-actions flex gap-1 flex-wrap mt-2" style="border-top: 1px solid var(--border); padding-top: 0.5rem;">
                <button class="btn btn-secondary btn-small" onclick="getCacheStatus()">
                    <i class="fas fa-sync-alt"></i> Refresh
                </button>
                <button class="btn btn-danger btn-small" onclick="clearWeatherCache()">
                    <i class="fas fa-trash"></i> Clear Cache
                </button>
            </div>
        </div>
    `;
}

document.addEventListener('click', function (event) {
    const multiModal = document.getElementById('multiStationModal');
    const cacheModal = document.getElementById('cacheModal');

    if ( event.target === multiModal ) {
        closeMultiStationModal();
    }

    if ( event.target === cacheModal ) {
        closeCacheModal();
    }
});