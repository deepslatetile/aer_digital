let bookingData = {
    selectedFlight: null,
    flightDetails: null,
    passengerInfo: {},
    selectedServices: [],
    selectedSeat: null,
    selectedSeatPrice: 0,
    seatmapConfig: null,
    existingBookings: [],
    bookingId: null,
    servicePrices: {},
    boardingPassStyle: 'default',
    isEditMode: false,
    editingBookingId: null,
    editingBookingData: null
};

function formatDate(date) {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}.${month} ${hours}:${minutes}`;
}

function formatTimeFromTimestamp(timestamp) {
    if ( !timestamp ) return '';
    try {
        const date = new Date(timestamp * 1000);
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
    } catch ( e ) {
        return String(timestamp);
    }
}

async function getCurrentUser() {
    try {
        const response = await fetch('/api/auth/me');
        if ( response.ok ) {
            return await response.json();
        }
        return null;
    } catch ( error ) {
        console.error('Error getting current user:', error);
        return null;
    }
}

function showStep(stepNumber) {
    document.querySelectorAll('.booking-step').forEach(step => {
        step.classList.remove('active');
        step.style.display = 'none';
    });
    const stepElement = document.getElementById('step' + stepNumber);
    if ( stepElement ) {
        stepElement.classList.add('active');
        stepElement.style.display = 'block';
    }

    document.querySelectorAll('.step').forEach(step => {
        step.classList.remove('active');
        step.classList.remove('completed');
    });

    document.querySelectorAll('.step').forEach(step => {
        const stepNum = parseInt(step.getAttribute('data-step'));
        if ( stepNum < stepNumber ) {
            step.classList.add('completed');
        } else if ( stepNum === stepNumber ) {
            step.classList.add('active');
        }
    });

    if ( stepNumber === 4 ) {
        loadSeatmap();
    } else if ( stepNumber === 5 ) {
        updateConfirmationSummary();
    }
}

function nextStep(stepNumber) {
    if ( stepNumber === 2 && !bookingData.selectedFlight && !bookingData.isEditMode ) {
        alert('Please select a flight first');
        return;
    }
    if ( stepNumber === 3 ) {
        const passengerName = document.getElementById('passengerName').value;
        const discordId = document.getElementById('discordId').value;
        const userId = document.getElementById('userId').value;

        if ( !passengerName || !discordId || !userId ) {
            alert('Please fill in all required passenger information');
            return;
        }

        bookingData.passengerInfo = {
            name: passengerName,
            discordId: discordId,
            userId: userId,
            specialRequests: document.getElementById('specialRequests').value
        };
        loadServices();
    }
    if ( stepNumber === 5 && !bookingData.selectedSeat ) {
        alert('Please select a seat first');
        return;
    }

    showStep(stepNumber);
}

function prevStep(stepNumber) {
    showStep(stepNumber);
}

async function loadFlights() {
    const flightList = document.getElementById('flightList');
    if ( !flightList ) return;

    flightList.innerHTML = '<div class="loading" style="grid-column: 1 / -1;"><i class="fas fa-spinner fa-spin"></i><p>Loading flights...</p></div>';

    try {
        const response = await fetch('/api/get/schedule');

        if ( !response.ok ) {
            throw new Error('Failed to load flights');
        }

        const flights = await response.json();

        if ( flights.length === 0 ) {
            flightList.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1;"><i class="fas fa-plane-slash"></i><h3>No flights available</h3></div>';
            return;
        }

        flightList.innerHTML = flights.map(flight => {
            const safeFlightNumber = flight.flight_number.replace(/'/g, "\\'");
            const isSelected = bookingData.selectedFlight === flight.flight_number;

            return `
            <div class="card card-flight ${isSelected ? 'selected' : ''}" onclick="selectFlight('${safeFlightNumber}')" data-flight="${flight.flight_number}">
                <div class="flex-between gap-1 mb-1">
                    <div class="flight-number">Flight ${flight.flight_number}</div>
                    <span class="badge badge-${flight.status ? flight.status.toLowerCase().replace(/ /g, '-') : 'scheduled'}">${flight.status || 'Scheduled'}</span>
                </div>
                <div class="flex flex-wrap gap-2" style="justify-content: space-evenly;">
                    <div class="text-center">
                        <div class="text-xl fw-700">${flight.display_departure || flight.departure}</div>
                        <div class="text-sm text-secondary">Departure</div>
                    </div>
                    <div class="route-arrow"><i class="fas fa-long-arrow-alt-right"></i></div>
                    <div class="text-center">
                        <div class="text-xl fw-700">${flight.display_arrival || flight.arrival}</div>
                        <div class="text-sm text-secondary">Arrival</div>
                    </div>
                </div>
                <div class="text-center mt-2">
                    <div class="text-lg fw-600">${formatDate(new Date(flight.datetime * 1000))}</div>
                    <div class="text-sm text-secondary">Arrival: ${formatTimeFromTimestamp(flight.arrival_time)}</div>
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

        const searchInput = document.getElementById('flightSearch');
        if ( searchInput ) {
            searchInput.addEventListener('input', function () {
                const searchTerm = this.value.toLowerCase();
                const flightCards = document.querySelectorAll('.card-flight');

                flightCards.forEach(card => {
                    const text = card.textContent.toLowerCase();
                    card.style.display = text.includes(searchTerm) ? 'block' : 'none';
                });
            });
        }

    } catch ( error ) {
        console.error('Error loading flights:', error);
        flightList.innerHTML = '<div class="alert alert-error">Failed to load flights. Please try again.</div>';
    }
}

function selectFlight(flightNumber) {
    document.querySelectorAll('.card-flight').forEach(card => {
        card.classList.remove('selected');
    });

    const selectedCard = document.querySelector('.card-flight[data-flight="' + flightNumber + '"]');
    if ( selectedCard ) {
        selectedCard.classList.add('selected');
    }

    const selectFlightBtn = document.getElementById('selectFlightBtn');
    if ( selectFlightBtn ) {
        selectFlightBtn.disabled = false;
    }

    bookingData.selectedFlight = flightNumber;
    loadFlightDetails(flightNumber);
}

async function loadFlightDetails(flightNumber) {
    try {
        const response = await fetch('/api/get/schedule');
        if ( response.ok ) {
            const flights = await response.json();
            const flight = flights.find(f => f.flight_number === flightNumber);

            if ( flight ) {
                bookingData.flightDetails = flight;
                bookingData.boardingPassStyle = flight.boarding_pass_default || 'default';
                await loadExistingBookings(flightNumber);
            }
        }
    } catch ( error ) {
        console.error('Error loading flight details:', error);
    }
}

async function loadExistingBookings(flightNumber) {
    try {
        const response = await fetch('/api/get/bookings_data/' + flightNumber);
        if ( response.ok ) {
            bookingData.existingBookings = await response.json();
        }
    } catch ( error ) {
        console.error('Error loading existing bookings:', error);
    }
}

async function checkAuthStatus() {
    const user = await getCurrentUser();
    const authInfo = document.getElementById('authInfo');

    if ( user && authInfo ) {
        authInfo.style.display = 'block';
        bookingData.userInfo = user;
    } else {
        if ( authInfo ) {
            authInfo.style.display = 'none';
        }
    }
}

async function loadProfileInfo() {
    const user = await getCurrentUser();
    if ( user ) {
        const passengerName = document.getElementById('passengerName');
        const discordId = document.getElementById('discordId');
        const userId = document.getElementById('userId');

        if ( passengerName ) passengerName.value = user.nickname || '';
        if ( discordId ) discordId.value = user.social_id || '';
        if ( userId ) userId.value = user.virtual_id || '';

        bookingData.userId = user.id;
    }
}

async function loadServices() {
    const servicesList = document.getElementById('servicesList');
    if ( !servicesList ) return;

    servicesList.innerHTML = '<div class="loading" style="grid-column: 1 / -1;"><i class="fas fa-spinner fa-spin"></i><p>Loading services...</p></div>';

    try {
        if ( !bookingData.flightDetails || !bookingData.flightDetails.pax_service ) {
            servicesList.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1;"><i class="fas fa-concierge-bell"></i><h3>No services available</h3></div>';
            return;
        }

        const servicesString = bookingData.flightDetails.pax_service;
        let availableServices = [];

        if ( servicesString && servicesString.trim() !== '' ) {
            try {
                const serviceNames = JSON.parse(servicesString);
                if ( Array.isArray(serviceNames) ) {
                    const servicesResponse = await fetch('/api/get/flight_configs/service');
                    if ( servicesResponse.ok ) {
                        const servicesData = await servicesResponse.json();
                        availableServices = serviceNames.map(serviceName => {
                            const serviceConfig = servicesData.configs.find(config => config.name === serviceName);
                            if ( serviceConfig ) {
                                return {
                                    name: serviceConfig.name,
                                    price: serviceConfig.data?.price || 0,
                                    description: serviceConfig.description || ''
                                };
                            } else {
                                return { name: serviceName, price: 0, description: '' };
                            }
                        });
                    } else {
                        availableServices = serviceNames.map(serviceName => (
                            { name: serviceName, price: 0 }
                        ));
                    }
                } else {
                    const serviceNames = servicesString.split(',').map(s => s.trim()).filter(s => s !== '');
                    availableServices = serviceNames.map(serviceName => (
                        { name: serviceName, price: 0 }
                    ));
                }
            } catch ( e ) {
                const serviceNames = servicesString.split(',').map(s => s.trim()).filter(s => s !== '');
                availableServices = serviceNames.map(serviceName => (
                    { name: serviceName, price: 0 }
                ));
            }
        }

        if ( availableServices.length === 0 ) {
            servicesList.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1;"><i class="fas fa-concierge-bell"></i><h3>No services available</h3></div>';
            return;
        }

        servicesList.innerHTML = availableServices.map(service => {
            const safeServiceName = service.name.replace(/'/g, "\\'").replace(/"/g, '\\"');
            const isSelected = bookingData.selectedServices.some(s => s.name === service.name);

            return `
                <div class="card card-service ${isSelected ? 'selected' : ''}" onclick="toggleService('${safeServiceName}', ${service.price})" data-service="${safeServiceName}">
                    <div class="service-header flex-between mb-1">
                        <span class="service-name fw-500">${service.name}</span>
                        <span class="service-price text-accent fw-600">{{ CURRENCY_SYMBOL }}${service.price}</span>
                    </div>
                    ${service.description ? '<div class="service-description text-sm text-secondary">' + service.description + '</div>' : ''}
                </div>
            `;
        }).join('');

        updateSelectedServicesList();

    } catch ( error ) {
        console.error('Error loading services:', error);
        servicesList.innerHTML = '<div class="alert alert-error">Failed to load services. Please try again.</div>';
    }
}

function toggleService(serviceName, servicePrice) {
    const serviceItem = document.querySelector('.card-service[data-service="' + serviceName + '"]');
    const existingServiceIndex = bookingData.selectedServices.findIndex(s => s.name === serviceName);

    if ( existingServiceIndex === -1 ) {
        bookingData.selectedServices.push({ name: serviceName, price: servicePrice });
        if ( serviceItem ) {
            serviceItem.classList.add('selected');
        }
    } else {
        bookingData.selectedServices.splice(existingServiceIndex, 1);
        if ( serviceItem ) {
            serviceItem.classList.remove('selected');
        }
    }

    updateSelectedServicesList();
}

function updateSelectedServicesList() {
    const selectedList = document.getElementById('selectedServicesList');
    if ( !selectedList ) return;

    if ( bookingData.selectedServices.length === 0 ) {
        selectedList.innerHTML = '<p class="text-muted">No services selected</p>';
        return;
    }

    selectedList.innerHTML = bookingData.selectedServices.map(service => {
        const safeServiceName = service.name.replace(/'/g, "\\'").replace(/"/g, '\\"');
        return `
        <div class="selected-service-item flex-between" style="padding: 0.3rem 0; border-bottom: 1px solid var(--border);">
            <div class="service-info flex-between gap-2" style="flex: 1;">
                <span class="service-name">${service.name}</span>
                <span class="service-price text-accent">{{ CURRENCY_SYMBOL }}${service.price}</span>
            </div>
            <button class="remove-service btn btn-danger btn-small" onclick="removeService('${safeServiceName}')" style="padding: 0.2rem 0.5rem;">
                <i class="fas fa-times"></i>
            </button>
        </div>
        `;
    }).join('');
}

function removeService(serviceName) {
    const index = bookingData.selectedServices.findIndex(s => s.name === serviceName);
    if ( index !== -1 ) {
        bookingData.selectedServices.splice(index, 1);
        const serviceItem = document.querySelector('.card-service[data-service="' + serviceName + '"]');
        if ( serviceItem ) {
            serviceItem.classList.remove('selected');
        }
        updateSelectedServicesList();
    }
}

async function loadSeatmap() {
    if ( !bookingData.selectedFlight || !bookingData.flightDetails ) {
        const seatmap = document.getElementById('seatmap');
        if ( seatmap ) {
            seatmap.innerHTML = '<div class="alert alert-error">Please select a flight first</div>';
        }
        return;
    }

    const seatmap = document.getElementById('seatmap');
    if ( !seatmap ) return;

    seatmap.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Loading seatmap...</p></div>';

    try {
        const seatmapConfigName = bookingData.flightDetails.seatmap;

        if ( !seatmapConfigName ) {
            seatmap.innerHTML = '<div class="alert alert-error">Seatmap configuration not available for this flight</div>';
            return;
        }

        const configResponse = await fetch('/api/get/flight_configs/cabin_layout');
        if ( !configResponse.ok ) {
            throw new Error('Failed to load cabin layouts');
        }

        const configData = await configResponse.json();
        const seatmapConfig = configData.configs.find(config => config.name === seatmapConfigName);

        if ( !seatmapConfig ) {
            throw new Error('Seatmap config not found: ' + seatmapConfigName);
        }

        if ( seatmapConfig.data ) {
            bookingData.seatmapConfig = seatmapConfig.data;
            renderSeatmap();
        } else {
            seatmap.innerHTML = '<div class="alert alert-error">Seatmap configuration data is empty</div>';
        }

    } catch ( error ) {
        console.error('Error loading seatmap:', error);
        seatmap.innerHTML = '<div class="alert alert-error">Failed to load seatmap: ' + error.message + '</div>';
    }
}

function renderSeatmap() {
    if ( !bookingData.seatmapConfig ) {
        const seatmap = document.getElementById('seatmap');
        if ( seatmap ) {
            seatmap.innerHTML = '<div class="empty-state"><i class="fas fa-chair"></i><h3>No seatmap configuration available</h3></div>';
        }
        return;
    }

    const seatmap = document.getElementById('seatmap');
    if ( !seatmap ) return;

    const config = bookingData.seatmapConfig;
    let seatmapHTML = '';

    if ( !config.classes || !Array.isArray(config.classes) || config.classes.length === 0 ) {
        seatmap.innerHTML = '<div class="alert alert-error">No cabin classes defined in seatmap configuration</div>';
        return;
    }

    let currentDeck = null;

    config.classes.forEach(cabinClass => {
        seatmapHTML += '<div class="cabin-class">';

        if ( !cabinClass.rows || !Array.isArray(cabinClass.rows) || cabinClass.rows.length < 2 ) {
            seatmapHTML += '<div class="alert alert-error">Invalid row configuration</div></div>';
            return;
        }

        if ( !cabinClass.seat_letters || !Array.isArray(cabinClass.seat_letters) ) {
            seatmapHTML += '<div class="alert alert-error">Invalid seat letters configuration</div></div>';
            return;
        }

        const startRow = cabinClass.rows[0];
        const endRow = cabinClass.rows[1];

        for ( let row = startRow; row <= endRow; row++ ) {
            let deck = null;
            let displayRow = row;
            let deckLabel = '';

            if ( row >= 100 && row <= 999 ) {
                const deckNumber = Math.floor(row / 100);
                displayRow = row % 100;

                if ( deckNumber === 1 ) {
                    deck = 'main';
                    deckLabel = 'Main Deck';
                } else if ( deckNumber === 2 ) {
                    deck = 'upper';
                    deckLabel = 'Upper Deck';
                } else {
                    deck = 'deck_' + deckNumber;
                    deckLabel = 'Deck ' + deckNumber;
                }

                if ( displayRow === 0 ) displayRow = 100;
            }

            if ( deck && deck !== currentDeck ) {
                currentDeck = deck;
                seatmapHTML += `
                    <div class="deck-divider">
                        <span class="deck-label">${deckLabel}</span>
                    </div>
                `;
            }

            seatmapHTML += '<div class="seat-row">';
            seatmapHTML += `<div class="row-number">${row}</div>`;
            seatmapHTML += '<div class="seats">';

            const aisles = cabinClass.aisles_after || [];
            const seatsPerRow = cabinClass.seat_letters.length;

            const aisleCounts = {};
            aisles.forEach(pos => {
                aisleCounts[pos] = (
                                       aisleCounts[pos] || 0
                                   ) + 1;
            });

            for ( let i = 0; i < seatsPerRow; i++ ) {
                const seatLetter = cabinClass.seat_letters[i];
                const seatId = row + seatLetter;
                const seatStatus = getSeatStatus(seatId);
                const seatClass = getSeatClassType(cabinClass.name);
                const seatPrice = getSeatPrice(seatId, cabinClass);

                seatmapHTML += createSeatHTML(seatId, seatLetter, seatStatus, seatClass, seatPrice);
                const pos = i + 1;
                const count = aisleCounts[pos] || 0;
                for ( let a = 0; a < count; a++ ) {
                    seatmapHTML += '<div class="aisle" title="Aisle"></div>';
                }
            }

            seatmapHTML += '</div></div>';
        }

        seatmapHTML += '</div>';
    });

    seatmap.innerHTML = seatmapHTML;

    if ( bookingData.isEditMode && bookingData.selectedSeat ) {
        setTimeout(() => {
            selectSeat(bookingData.selectedSeat, bookingData.selectedSeatPrice);
        }, 100);
    }
}

function getSeatPrice(seatId, cabinClass) {
    if ( cabinClass.seat_prices && cabinClass.seat_prices[seatId] ) {
        return cabinClass.seat_prices[seatId];
    }
    return cabinClass.base_price || 0;
}

function getSeatStatus(seatId) {
    if ( bookingData.seatmapConfig.disabled_seats &&
         bookingData.seatmapConfig.disabled_seats.includes(seatId) ) {
        return 'disabled';
    }

    if ( bookingData.existingBookings &&
         bookingData.existingBookings.some(booking => booking.seat === seatId) ) {
        if ( bookingData.isEditMode && bookingData.editingBookingData &&
             bookingData.editingBookingData.seat === seatId ) {
            return 'available';
        }
        return 'occupied';
    }

    return 'available';
}

function createSeatHTML(seatId, seatLetter, status, seatClass, price) {
    const priceDisplay = price > 0 ? '<div class="seat-price">{{ CURRENCY_SYMBOL }}' + price + '</div>' : '';
    const isSelected = bookingData.isEditMode && bookingData.selectedSeat === seatId;

    return '<div class="seat ' + seatClass + ' ' + status + (
        isSelected ? ' selected' : ''
    ) + '" onclick="selectSeat(\'' + seatId + '\', ' + price + ')" data-seat="' + seatId + '" title="Seat ' + seatId + ' - {{ CURRENCY_SYMBOL }}' + price + '">' + seatLetter + priceDisplay + '</div>';
}

function selectSeat(seatId, price) {
    const seatElement = document.querySelector('.seat[data-seat="' + seatId + '"]');

    if ( !seatElement || seatElement.classList.contains('occupied') || seatElement.classList.contains('disabled') ) {
        return;
    }

    document.querySelectorAll('.seat').forEach(seat => {
        seat.classList.remove('selected');
    });

    seatElement.classList.add('selected');

    const confirmSeatBtn = document.getElementById('confirmSeatBtn');
    if ( confirmSeatBtn ) {
        confirmSeatBtn.disabled = false;
    }

    bookingData.selectedSeat = seatId;
    bookingData.selectedSeatPrice = price;

    updateSeatInfo(seatId, price);
}

function updateSeatInfo(seatId, price) {
    const seatDisplay = document.getElementById('selectedSeatDisplay');
    const seatDetails = document.getElementById('seatDetails');
    const priceInfo = document.getElementById('priceInfo');
    const priceAmount = document.getElementById('priceAmount');

    if ( seatDisplay ) seatDisplay.textContent = seatId;
    if ( priceAmount ) priceAmount.textContent = '{{ CURRENCY_SYMBOL }}' + price;
    if ( priceInfo ) priceInfo.style.display = 'block';

    let detailsHTML = '';
    const row = parseInt(seatId.match(/\d+/)[0]);

    const cabinClass = bookingData.seatmapConfig.classes.find(cls =>
                                                                  row >= cls.rows[0] && row <= cls.rows[1]
    );

    if ( cabinClass ) {
        detailsHTML += '<p><strong>Class:</strong> ' + cabinClass.name + '</p>';
    }

    if ( seatDetails ) {
        seatDetails.innerHTML = detailsHTML || '<p>No additional information available</p>';
    }
}

function updateConfirmationSummary() {
    const servicesTotal = bookingData.selectedServices.reduce((total, service) => total + (
        service.price || 0
    ), 0);
    const totalPrice = bookingData.selectedSeatPrice + servicesTotal;

    const flightSummary = document.getElementById('flightSummary');
    if ( flightSummary && bookingData.flightDetails ) {
        flightSummary.innerHTML = `
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Flight</span>
                <span class="summary-value text fw-500">${bookingData.flightDetails.flight_number}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Route</span>
                <span class="summary-value text fw-500">${bookingData.flightDetails.display_departure || bookingData.flightDetails.departure} → ${bookingData.flightDetails.display_arrival || bookingData.flightDetails.arrival}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Departure</span>
                <span class="summary-value text fw-500">${formatDate(new Date(bookingData.flightDetails.datetime * 1000))}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Arrival</span>
                <span class="summary-value text fw-500">${formatTimeFromTimestamp(bookingData.flightDetails.arrival_time)}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Aircraft</span>
                <span class="summary-value text fw-500">${bookingData.flightDetails.aircraft}</span>
            </div>
        `;
    }

    const passengerSummary = document.getElementById('passengerSummary');
    if ( passengerSummary ) {
        const passengerName = document.getElementById('passengerName').value;
        const discordId = document.getElementById('discordId').value;
        const userId = document.getElementById('userId').value;
        const specialRequests = document.getElementById('specialRequests').value;

        let passengerHTML = `
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Name</span>
                <span class="summary-value text fw-500">${passengerName}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Discord ID</span>
                <span class="summary-value text fw-500">${discordId}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Roblox ID</span>
                <span class="summary-value text fw-500">${userId}</span>
            </div>
        `;

        if ( specialRequests ) {
            passengerHTML += `
                <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                    <span class="summary-label text-secondary">Special Requests</span>
                    <span class="summary-value text fw-500">${specialRequests}</span>
                </div>
            `;
        }

        passengerSummary.innerHTML = passengerHTML;
    }

    const servicesSummary = document.getElementById('servicesSummary');
    if ( servicesSummary ) {
        if ( bookingData.selectedServices.length > 0 ) {
            servicesSummary.innerHTML = bookingData.selectedServices.map(service => `
                <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                    <span class="summary-label text-secondary">${service.name}</span>
                    <span class="summary-value text fw-500">{{ CURRENCY_SYMBOL }}${service.price}</span>
                </div>
            `).join('');
        } else {
            servicesSummary.innerHTML = '<p class="text-muted">No additional services selected</p>';
        }
    }

    const seatSummary = document.getElementById('seatSummary');
    if ( seatSummary && bookingData.selectedSeat ) {
        seatSummary.innerHTML = `
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Seat</span>
                <span class="summary-value text fw-500">${bookingData.selectedSeat}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Class</span>
                <span class="summary-value text fw-500">${getSeatClass(bookingData.selectedSeat)}</span>
            </div>
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Seat Price</span>
                <span class="summary-value text fw-500">{{ CURRENCY_SYMBOL }}${bookingData.selectedSeatPrice}</span>
            </div>
        `;
    }

    const priceSummary = document.getElementById('priceSummary');
    if ( priceSummary ) {
        let priceHTML = `
            <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                <span class="summary-label text-secondary">Seat Price</span>
                <span class="summary-value text fw-500">{{ CURRENCY_SYMBOL }}${bookingData.selectedSeatPrice}</span>
            </div>
        `;

        if ( servicesTotal > 0 ) {
            priceHTML += `
                <div class="summary-item flex-between" style="padding: 0.3rem 0;">
                    <span class="summary-label text-secondary">Services Total</span>
                    <span class="summary-value text fw-500">{{ CURRENCY_SYMBOL }}${servicesTotal}</span>
                </div>
            `;
        }

        priceHTML += `
            <div class="summary-item flex-between total-price" style="padding: 0.3rem 0; border-top: 1px solid var(--border); margin-top: 0.3rem; padding-top: 0.3rem;">
                <span class="summary-label text-secondary fw-600">Total</span>
                <span class="summary-value text-accent text-lg fw-700">{{ CURRENCY_SYMBOL }}${totalPrice}</span>
            </div>
        `;

        priceSummary.innerHTML = priceHTML;
    }
}

function getSeatClass(seatId) {
    if ( !bookingData.seatmapConfig || !bookingData.seatmapConfig.classes ) {
        return 'Economy';
    }

    const row = parseInt(seatId.match(/\d+/)[0]);
    if ( isNaN(row) ) return 'Economy';

    for ( const cabinClass of bookingData.seatmapConfig.classes ) {
        if ( cabinClass.rows && row >= cabinClass.rows[0] && row <= cabinClass.rows[1] ) {
            return cabinClass.name || 'Economy';
        }
    }

    return 'Economy';
}

async function completeBooking() {
    const completeBtn = document.getElementById('completeBookingBtn');
    if ( !completeBtn ) return;

    completeBtn.disabled = true;
    completeBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

    try {
        const passengerName = document.getElementById('passengerName').value;
        const discordId = document.getElementById('discordId').value;
        const userId = document.getElementById('userId').value;
        const specialRequests = document.getElementById('specialRequests').value;

        if ( !passengerName || !discordId || !userId ) {
            throw new Error('Please fill in all required passenger information');
        }

        if ( !bookingData.selectedSeat ) {
            throw new Error('Please select a seat first');
        }

        if ( bookingData.isEditMode && bookingData.editingBookingId ) {
            const updateData = {
                passenger_name: passengerName,
                seat: bookingData.selectedSeat,
                serve_class: getSeatClass(bookingData.selectedSeat),
                pax_service: bookingData.selectedServices.map(s => s.name).join(', '),
                note: specialRequests
            };

            const response = await fetch(`/api/update/booking/${bookingData.editingBookingId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
                },
                body: JSON.stringify(updateData)
            });

            const result = await response.json();

            if ( response.ok ) {
                showSuccessStep(bookingData.editingBookingId);
            } else {
                throw new Error(result.error || 'Booking update failed');
            }
        } else {
            const user = await getCurrentUser();
            const user_id = user ? user.id : -1;

            const bookingDataToSend = {
                flight_number: bookingData.selectedFlight,
                seat: bookingData.selectedSeat,
                serve_class: getSeatClass(bookingData.selectedSeat),
                pax_service: bookingData.selectedServices.map(s => s.name).join(', '),
                user_id: user_id,
                boarding_pass: bookingData.boardingPassStyle,
                note: specialRequests,
                passenger_name: passengerName,
                social_id: discordId,
                virtual_id: ''
            };

            const response = await fetch('/api/post/booking/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
                },
                body: JSON.stringify(bookingDataToSend)
            });

            const result = await response.json();

            if ( response.ok ) {
                bookingData.bookingId = result.booking_id;
                showSuccessStep(result.booking_id);
            } else {
                throw new Error(result.error || 'Booking failed');
            }
        }

    } catch ( error ) {
        console.error('Booking error:', error);
        alert('Booking failed: ' + error.message);
        completeBtn.disabled = false;
        completeBtn.innerHTML = '<i class="fas fa-check"></i> ' +
                                (
                                    bookingData.isEditMode ? 'Update Booking' : 'Complete Booking'
                                );
    }
}

function showSuccessStep(bookingId) {
    const bookingIdDisplay = document.getElementById('bookingIdDisplay');
    if ( bookingIdDisplay ) {
        bookingIdDisplay.textContent = bookingId;
    }

    const completeBtn = document.getElementById('completeBookingBtn');
    if ( completeBtn ) {
        completeBtn.innerHTML = '<i class="fas fa-check"></i> ' +
                                (
                                    bookingData.isEditMode ? 'Update Booking' : 'Complete Booking'
                                );
        completeBtn.disabled = false;
    }

    showStep(6);
    generatePreview();
}

async function generatePreview() {
    if ( !bookingData.bookingId && !bookingData.editingBookingId ) {
        alert('No booking ID available');
        return;
    }

    const preview = document.getElementById('boardingPassPreview');
    if ( !preview ) return;

    preview.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Generating preview...</p></div>';

    try {
        const bookingId = bookingData.bookingId || bookingData.editingBookingId;
        const response = await fetch('/api/get/boarding_pass/' + bookingId + '/' + bookingData.boardingPassStyle);

        if ( response.ok ) {
            const blob = await response.blob();
            const imageUrl = URL.createObjectURL(blob);
            preview.innerHTML = '<div style="text-align: center;"><img src="' + imageUrl + '" alt="Boarding Pass Preview" style="max-width: 100%; max-height: 350px; border-radius: 8px;" /></div>';
        } else {
            preview.innerHTML = '<div class="alert alert-error">Failed to generate preview: ' + response.status + '</div>';
        }
    } catch ( error ) {
        console.error('Error generating preview:', error);
        preview.innerHTML = '<div class="alert alert-error">Failed to generate preview: ' + error.message + '</div>';
    }
}

async function downloadBoardingPass(format) {
    if ( !bookingData.bookingId && !bookingData.editingBookingId ) {
        alert('No booking ID available');
        return;
    }

    try {
        let url, filename;
        const bookingId = bookingData.bookingId || bookingData.editingBookingId;

        if ( format === 'png' ) {
            url = '/api/get/boarding_pass/' + bookingId + '/' + bookingData.boardingPassStyle;
            filename = 'boarding-pass-' + bookingId + '.png';
        } else if ( format === 'pdf' ) {
            url = '/api/get/boarding_pass_pdf/' + bookingId + '/' + bookingData.boardingPassStyle;
            filename = 'boarding-pass-' + bookingId + '.pdf';
        } else {
            throw new Error('Invalid format');
        }

        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

    } catch ( error ) {
        console.error('Download error:', error);
        alert('Failed to download boarding pass');
    }
}

function goToHome() {
    window.location.href = '/';
}

function viewMyBookings() {
    window.location.href = '/my-bookings';
}

async function loadBookingForEdit(bookingId) {
    try {
        const response = await fetch(`/api/get/booking/${bookingId}`);
        if ( !response.ok ) {
            throw new Error('Failed to load booking details');
        }

        const booking = await response.json();
        bookingData.editingBookingId = bookingId;
        bookingData.editingBookingData = booking;
        bookingData.isEditMode = true;

        bookingData.selectedFlight = booking.flight_number;
        await loadFlightDetails(booking.flight_number);

        setTimeout(() => {
            loadSeatmap();
        }, 500);

        const passengerNameField = document.getElementById('passengerName');
        const discordIdField = document.getElementById('discordId');
        const userIdField = document.getElementById('userId');
        const specialRequestsField = document.getElementById('specialRequests');

        if ( passengerNameField ) passengerNameField.value = booking.passenger_name || '';
        if ( specialRequestsField ) specialRequestsField.value = booking.note || '';

        if ( booking.user_id && booking.user_id !== '-1' ) {
            try {
                const userResponse = await fetch(`/api/get/user/${booking.user_id}`);
                if ( userResponse.ok ) {
                    const user = await userResponse.json();
                    if ( discordIdField ) discordIdField.value = user.social_id || '';
                    if ( userIdField ) userIdField.value = user.virtual_id || '';
                    if ( passengerNameField ) passengerNameField.value = user.nickname || '';
                }
            } catch ( userError ) {
                console.error('Error loading user info:', userError);
            }
        }

        if ( booking.pax_service ) {
            const services = booking.pax_service.split(',').map(s => s.trim()).filter(s => s !== '');
            bookingData.selectedServices = services.map(serviceName => (
                { name: serviceName, price: 0 }
            ));
        }

        bookingData.selectedSeat = booking.seat;
        bookingData.selectedSeatPrice = 0;

        document.querySelectorAll('.step').forEach((step, index) => {
            if ( index === 0 ) {
                step.classList.add('active');
            } else {
                step.classList.remove('active');
            }
        });

        showStep(2);

        const selectFlightBtn = document.getElementById('selectFlightBtn');
        if ( selectFlightBtn ) {
            selectFlightBtn.disabled = false;
            selectFlightBtn.textContent = 'Flight Selected';
        }

        const completeBtn = document.getElementById('completeBookingBtn');
        if ( completeBtn ) {
            completeBtn.innerHTML = '<i class="fas fa-save"></i> Update Booking';
        }

    } catch ( error ) {
        console.error('Error loading booking for edit:', error);
        alert('Failed to load booking for editing. Please try again.');
    }
}

document.addEventListener('DOMContentLoaded', function () {
    const urlParams = new URLSearchParams(window.location.search);
    const bookingId = urlParams.get('booking_id');

    if ( bookingId ) {
        loadBookingForEdit(bookingId);
    } else {
        loadFlights();
        checkAuthStatus();
    }

    document.querySelectorAll('.step').forEach(step => {
        step.addEventListener('click', function () {
            const stepNumber = parseInt(this.getAttribute('data-step'));
            const currentStep = getCurrentStep();

            if ( stepNumber <= currentStep + 1 ) {
                showStep(stepNumber);
                if ( stepNumber === 3 && bookingData.selectedFlight ) {
                    loadServices();
                } else if ( stepNumber === 4 && bookingData.selectedFlight ) {
                    loadSeatmap();
                } else if ( stepNumber === 5 ) {
                    updateConfirmationSummary();
                }
            }
        });
    });
});

function getCurrentStep() {
    const activeStep = document.querySelector('.booking-step.active');
    if ( activeStep ) {
        return parseInt(activeStep.id.replace('step', ''));
    }
    return 1;
}