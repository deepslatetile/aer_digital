async function loadSchedule() {
    const scheduleList = document.getElementById('scheduleList');
    scheduleList.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Loading flight schedule...</p></div>';

    try {
        const response = await fetch('/api/get/schedule');

        if ( !response.ok ) {
            throw new Error('Failed to load schedule');
        }

        const flights = await response.json();

        if ( flights.length === 0 ) {
            scheduleList.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-plane-slash"></i>
                    <h3>No flights scheduled</h3>
                    <p>Check back later for updated flight schedules</p>
                </div>
            `;
            return;
        }

        scheduleList.innerHTML = flights.map(flight => {
            const statusClass = getStatusBadgeClass(flight.status);
            return `
            <div class="card card-flight">
                <div class="flex-between gap-1 mb-1">
                    <div class="flight-number">Flight ${flight.flight_number}</div>
                    <span class="badge ${statusClass}">${flight.status || 'Scheduled'}</span>
                </div>
                <div class="flex flex-wrap gap-2" style="justify-content: space-evenly;">
                    <div class="text-center">
                        <div class="text-xl fw-700">${flight.display_departure || flight.departure}</div>
                        <div class="text-sm text-secondary">From</div>
                    </div>
                    <div class="route-arrow"><i class="fas fa-long-arrow-alt-right"></i></div>
                    <div class="text-center">
                        <div class="text-xl fw-700">${flight.display_arrival || flight.arrival}</div>
                        <div class="text-sm text-secondary">To</div>
                    </div>
                </div>
                <div class="text-center mt-2">
                    <div class="text-lg fw-600">${formatDate(new Date(flight.datetime * 1000))}</div>
                    <div class="text-sm text-secondary">Arrival: ${formatDate(new Date(flight.arrival_time * 1000))}</div>
                </div>
                <div class="grid grid-2 mt-2" style="border-top: 1px solid var(--border); padding-top: 1rem;">
                    <div class="text-center">
                        <div class="text-xs text-muted">Aircraft</div>
                        <div class="text-sm fw-500">${flight.aircraft}</div>
                    </div>
                    <div class="text-center">
                        <div class="text-xs text-muted">Flying</div>
                        <div class="text-sm fw-500">${flight.flying_count || 0} passengers</div>
                    </div>
                </div>
            </div>
            `;
        }).join('');

    } catch ( error ) {
        console.error('Error loading schedule:', error);
        scheduleList.innerHTML = '<div class="alert alert-error">Failed to load flight schedule. Please try again.</div>';
    }
}

function getStatusBadgeClass(status) {
    const map = {
        'On time': 'badge-success',
        'Scheduled': 'badge-info',
        'Check-In': 'badge-info',
        'Enroute': 'badge-accent',
        'Arrived': 'badge-info',
        'Delayed': 'badge-warning',
        'Cancelled': 'badge-danger'
    };
    return map[status] || 'badge-info';
}

function formatDate(date) {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}.${month} ${hours}:${minutes}`;
}

function setupSearch() {
    const searchInput = document.getElementById('searchInput');
    if ( !searchInput ) return;

    searchInput.addEventListener('input', function () {
        const searchTerm = this.value.toLowerCase();
        const flightCards = document.querySelectorAll('.card-flight');

        flightCards.forEach(card => {
            const text = card.textContent.toLowerCase();
            card.style.display = text.includes(searchTerm) ? 'block' : 'none';
        });
    });
}

document.addEventListener('DOMContentLoaded', function () {
    loadSchedule();
    setupSearch();
});