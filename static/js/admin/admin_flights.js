let seatmaps = [];
let boardingStyles = [];
let availableServices = [];
let currentFlightId = null;


async function loadConfigurations() {
    try {
        const seatmapsResponse = await fetch('/api/get/flight_configs/cabin_layout');
        if ( seatmapsResponse.ok ) {
            const seatmapsData = await seatmapsResponse.json();
            seatmaps = seatmapsData.configs || [];
            populateSeatmaps();
        }

        const boardingResponse = await fetch('/api/get/flight_configs/boarding_style');
        if ( boardingResponse.ok ) {
            const boardingData = await boardingResponse.json();
            boardingStyles = boardingData.configs || [];
            populateBoardingStyles();
        } else {
            document.getElementById('boarding_pass_default').innerHTML = '<option value="">Error loading boarding styles</option>';
        }

        const servicesResponse = await fetch('/api/get/flight_configs/service');
        if ( servicesResponse.ok ) {
            const servicesData = await servicesResponse.json();
            availableServices = servicesData.configs || [];
            populateServices();
        }

    } catch ( error ) {
        console.error('Error loading configurations:', error);
        showAlert('Error loading configuration data', 'error');
    }
}


function populateSeatmaps() {
    const select = document.getElementById('seatmap');
    if ( !select ) return;

    select.innerHTML = '<option value="">Select or enter custom...</option>';

    if ( seatmaps.length === 0 ) {
        select.innerHTML += '<option value="custom">Enter custom seatmap...</option>';
        return;
    }

    seatmaps.forEach(seatmap => {
        const option = document.createElement('option');
        option.value = seatmap.name;
        option.textContent = `${seatmap.name}`;
        select.appendChild(option);
    });

    select.innerHTML += '<option value="custom">Enter custom seatmap...</option>';
}


function populateBoardingStyles() {
    const select = document.getElementById('boarding_pass_default');
    if ( !select ) return;

    select.innerHTML = '<option value="">Select boarding pass style...</option>';

    if ( boardingStyles.length === 0 ) {
        select.innerHTML = '<option value="">No boarding styles available</option>';
        return;
    }

    boardingStyles.forEach(style => {
        const option = document.createElement('option');
        option.value = style.name;
        const drawFunc = style.data?.draw_function || 'default';
        option.textContent = `${style.name} (${drawFunc})`;
        select.appendChild(option);
    });
}


function populateServices() {
    const container = document.getElementById('servicesCheckboxes');
    if ( !container ) return;

    container.innerHTML = '';

    if ( availableServices.length === 0 ) {
        container.innerHTML = '<div class="text-muted">No services available. Create your first service!</div>';
        return;
    }

    availableServices.forEach(service => {
        const checkboxItem = document.createElement('div');
        checkboxItem.className = 'checkbox-item';

        const price = service.data?.price || 0;

        checkboxItem.innerHTML = `
            <input type="checkbox" id="service_${service.id}" name="services" value="${service.name}" data-price="${price}">
            <label for="service_${service.id}">
                ${service.name}
                <br><small class="text-muted">${service.description || ''}</small>
            </label>
            <span class="service-price">$${price.toFixed(2)}</span>
        `;

        container.appendChild(checkboxItem);
    });
}


function setupComboInputs() {
    const statusSelect = document.getElementById('status');
    const mealSelect = document.getElementById('meal');
    const seatmapSelect = document.getElementById('seatmap');
    const boardingSelect = document.getElementById('boarding_pass_default');

    if ( statusSelect ) {
        statusSelect.addEventListener('change', function () {
            const customInput = document.getElementById('status_custom');
            if ( this.value === 'custom' ) {
                customInput.style.display = 'block';
                customInput.required = true;
            } else {
                customInput.style.display = 'none';
                customInput.required = false;
            }
        });
    }

    if ( mealSelect ) {
        mealSelect.addEventListener('change', function () {
            const customInput = document.getElementById('meal_custom');
            if ( this.value === 'custom' ) {
                customInput.style.display = 'block';
            } else {
                customInput.style.display = 'none';
            }
        });
    }

    if ( seatmapSelect ) {
        seatmapSelect.addEventListener('change', function () {
            const customInput = document.getElementById('seatmap_custom');
            if ( this.value === 'custom' ) {
                customInput.style.display = 'block';
                customInput.required = true;
            } else {
                customInput.style.display = 'none';
                customInput.required = false;
            }
        });
    }

    if ( boardingSelect ) {
        boardingSelect.addEventListener('change', function () {
            const customInput = document.getElementById('boarding_pass_custom');
            if ( this.value === 'custom' ) {
                customInput.style.display = 'block';
                customInput.required = true;
            } else {
                customInput.style.display = 'none';
                customInput.required = false;
            }
        });
    }
}


function getComboValue(selectId, customInputId) {
    const select = document.getElementById(selectId);
    const customInput = document.getElementById(customInputId);

    if ( selectId === 'boarding_pass_default' ) {
        return select ? select.value : '';
    }

    if ( select && select.value === 'custom' && customInput && customInput.value.trim() ) {
        return customInput.value.trim();
    }
    return select ? select.value : '';
}


function showAlert(message, type) {
    const alertsContainer = document.getElementById('adminAlerts');
    if ( !alertsContainer ) return;

    const alert = document.createElement('div');
    alert.className = `alert alert-${type}`;
    alert.textContent = message;

    alertsContainer.appendChild(alert);

    setTimeout(() => {
        alert.style.opacity = '0';
        alert.style.transition = 'opacity 0.5s ease';
        setTimeout(() => alert.remove(), 500);
    }, 5000);

    alert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}


function setupPreview() {
    const previewBtn = document.getElementById('previewBtn');
    if ( !previewBtn ) return;

    previewBtn.addEventListener('click', function () {
        const formId = this.closest('form')?.id;
        const form = document.getElementById(formId);
        if ( !form ) return;

        const formData = new FormData(form);
        const previewSection = document.getElementById('previewSection');
        const previewContent = document.getElementById('flightPreview');

        if ( !previewSection || !previewContent ) return;

        const status = getComboValue('status', 'status_custom');
        const meal = getComboValue('meal', 'meal_custom');
        const seatmap = getComboValue('seatmap', 'seatmap_custom');
        const boardingPass = getComboValue('boarding_pass_default', 'boarding_pass_custom');
        const routeType = document.getElementById('route_type')?.value || 'ptfs';

        if ( !formData.get('flight_number') || !formData.get('aircraft') ) {
            showAlert('Please fill in flight number and aircraft type first', 'error');
            return;
        }

        const selectedServices = Array.from(document.querySelectorAll('input[name="services"]:checked'))
                                      .map(checkbox => {
                                          const price = checkbox.getAttribute('data-price');
                                          return `${checkbox.value} ($${price})`;
                                      });

        let departureDisplay = formData.get('departure') || 'N/A';
        let arrivalDisplay = formData.get('arrival') || 'N/A';

        if ( routeType === 'ptfs' ) {
            const ptfsDeparture = formData.get('ptfs_departure');
            const ptfsArrival = formData.get('ptfs_arrival');

            if ( ptfsDeparture ) departureDisplay = `${departureDisplay} (${ptfsDeparture})`;
            if ( ptfsArrival ) arrivalDisplay = `${arrivalDisplay} (${ptfsArrival})`;
        }

        const departureDateTime = new Date(formData.get('datetime'));
        const departureTimeFormatted = departureDateTime.toLocaleString();

        const arrivalDateTime = new Date(formData.get('arrival_time'));
        const arrivalTimeFormatted = arrivalDateTime.toLocaleString();

        let previewHTML = `
            <div class="preview-item">
                <span class="preview-label">Flight Number:</span>
                <span class="preview-value">${formData.get('flight_number') || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Aircraft:</span>
                <span class="preview-value">${formData.get('aircraft') || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Route (${routeType}):</span>
                <span class="preview-value">${departureDisplay} → ${arrivalDisplay}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Departure Time:</span>
                <span class="preview-value">${departureTimeFormatted || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Arrival Time:</span>
                <span class="preview-value">${arrivalTimeFormatted || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Status:</span>
                <span class="preview-value">${status || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Route Type:</span>
                <span class="preview-value">${routeType === 'ptfs' ? 'PTFS (with codes)' : 'Real (airport names only)'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">PTFS Departure Code:</span>
                <span class="preview-value">${formData.get('ptfs_departure') || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">PTFS Arrival Code:</span>
                <span class="preview-value">${formData.get('ptfs_arrival') || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Meal Service:</span>
                <span class="preview-value">${meal || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Seatmap:</span>
                <span class="preview-value">${seatmap || 'N/A'}</span>
            </div>
            <div class="preview-item">
                <span class="preview-label">Boarding Pass Style:</span>
                <span class="preview-value">${boardingPass || 'N/A'}</span>
            </div>
        `;

        if ( selectedServices.length > 0 ) {
            previewHTML += `
                <div class="preview-item">
                    <span class="preview-label">Services:</span>
                    <span class="preview-value">${selectedServices.join(', ')}</span>
                </div>
            `;
        }

        previewContent.innerHTML = previewHTML;
        previewSection.style.display = 'block';
        previewSection.scrollIntoView({ behavior: 'smooth' });
    });
}

// ===== CREATE FLIGHT =====
function setupCreateForm() {
    const form = document.getElementById('createFlightForm');
    if ( !form ) return;

    form.addEventListener('submit', async function (e) {
        e.preventDefault();

        const formData = new FormData(this);

        const status = getComboValue('status', 'status_custom');
        const meal = getComboValue('meal', 'meal_custom');
        const seatmap = getComboValue('seatmap', 'seatmap_custom');
        const boardingPass = getComboValue('boarding_pass_default', 'boarding_pass_custom');
        const routeType = document.getElementById('route_type')?.value || 'ptfs';

        const departureDateTime = new Date(formData.get('datetime'));
        const datetime = Math.floor(departureDateTime.getTime() / 1000);

        const arrivalDateTime = new Date(formData.get('arrival_time'));
        const arrival_time = Math.floor(arrivalDateTime.getTime() / 1000);

        const flightData = {
            flight_number: formData.get('flight_number'),
            departure: formData.get('departure'),
            arrival: formData.get('arrival'),
            datetime: datetime,
            arrival_time: arrival_time,
            status: status,
            seatmap: seatmap,
            aircraft: formData.get('aircraft'),
            meal: meal,
            pax_service: JSON.stringify(Array.from(document.querySelectorAll('input[name="services"]:checked'))
                                             .map(checkbox => checkbox.value)),
            boarding_pass_default: boardingPass,
            ptfs_departure: formData.get('ptfs_departure'),
            ptfs_arrival: formData.get('ptfs_arrival'),
            route_type: routeType
        };

        const requiredFields = [
            'flight_number', 'departure', 'arrival', 'datetime',
            'arrival_time', 'status', 'seatmap', 'aircraft', 'boarding_pass_default', 'route_type'
        ];

        const missingFields = requiredFields.filter(field => {
            if ( field === 'datetime' ) return !formData.get('datetime');
            if ( field === 'arrival_time' ) return !formData.get('arrival_time');
            return !flightData[field];
        });

        if ( missingFields.length > 0 ) {
            showAlert(`Please fill all required fields: ${missingFields.join(', ')}`, 'error');
            return;
        }

        if ( departureDateTime <= new Date() ) {
            showAlert('Departure time must be in the future', 'error');
            return;
        }

        if ( arrival_time <= datetime ) {
            showAlert('Arrival time must be after departure time', 'error');
            return;
        }

        const createBtn = document.getElementById('createBtn');
        createBtn.disabled = true;
        createBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';

        try {
            const response = await fetch('/api/post/schedule', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
                },
                body: JSON.stringify(flightData)
            });

            if ( response.ok ) {
                showAlert('Flight created successfully!', 'success');
                form.reset();
                document.getElementById('previewSection').style.display = 'none';

                const now = new Date();
                const departureTime = new Date(now.getTime() + 60 * 60 * 1000);
                const arrivalTime = new Date(now.getTime() + 90 * 60 * 1000);

                document.getElementById('datetime').value = departureTime.toISOString().slice(0, 16);
                document.getElementById('arrival_time').value = arrivalTime.toISOString().slice(0, 16);
                document.getElementById('status').value = 'On time';
                document.getElementById('meal').value = 'Standard Meal Service';
                document.getElementById('route_type').value = 'ptfs';

                document.getElementById('status_custom').style.display = 'none';
                document.getElementById('meal_custom').style.display = 'none';

            } else {
                const error = await response.json();
                showAlert('Failed to create flight: ' + (
                    error.error || 'Unknown error'
                ), 'error');
            }
        } catch ( error ) {
            console.error('Error creating flight:', error);
            showAlert('Error creating flight: ' + error.message, 'error');
        } finally {
            createBtn.disabled = false;
            createBtn.innerHTML = '<i class="fas fa-plus"></i> Create Flight';
        }
    });
}

// ===== EDIT FLIGHT =====
function getFlightIdFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
}

async function loadFlightData(flightId) {
    try {
        const response = await fetch(`/api/get/schedule/${flightId}`);
        if ( !response.ok ) {
            throw new Error('Failed to load flight data');
        }

        const flightData = await response.json();
        populateForm(flightData);

    } catch ( error ) {
        console.error('Error loading flight data:', error);
        showAlert('Error loading flight data: ' + error.message, 'error');
    }
}

function populateForm(flightData) {
    document.getElementById('flightId').value = flightData.id;
    document.getElementById('flightNumber').value = flightData.flight_number;
    document.getElementById('departure').value = flightData.departure;
    document.getElementById('arrival').value = flightData.arrival;
    document.getElementById('aircraft').value = flightData.aircraft;
    document.getElementById('ptfs_departure').value = flightData.ptfs_departure || '';
    document.getElementById('ptfs_arrival').value = flightData.ptfs_arrival || '';
    document.getElementById('route_type').value = flightData.route_type || 'ptfs';

    const departureDate = new Date(flightData.datetime * 1000);
    const departureDateTimeString = departureDate.toISOString().slice(0, 16);
    document.getElementById('datetime').value = departureDateTimeString;

    if ( flightData.arrival_time ) {
        const arrivalDate = new Date(flightData.arrival_time * 1000);
        const arrivalDateTimeString = arrivalDate.toISOString().slice(0, 16);
        document.getElementById('arrival_time').value = arrivalDateTimeString;
    }

    setComboValue('status', 'status_custom', flightData.status);
    setComboValue('meal', 'meal_custom', flightData.meal);
    setComboValue('seatmap', 'seatmap_custom', flightData.seatmap);
    document.getElementById('boarding_pass_default').value = flightData.boarding_pass_default;

    try {
        const services = JSON.parse(flightData.pax_service || '[]');
        services.forEach(serviceName => {
            const checkbox = document.querySelector(`input[name="services"][value="${serviceName}"]`);
            if ( checkbox ) {
                checkbox.checked = true;
            }
        });
    } catch ( e ) {
        console.error('Error parsing services:', e);
    }
}

function setComboValue(selectId, customInputId, value) {
    const select = document.getElementById(selectId);
    const customInput = document.getElementById(customInputId);

    if ( !select ) return;

    let optionExists = false;
    for ( let option of select.options ) {
        if ( option.value === value ) {
            optionExists = true;
            break;
        }
    }

    if ( optionExists ) {
        select.value = value;
        if ( customInput ) customInput.style.display = 'none';
    } else {
        select.value = 'custom';
        if ( customInput ) {
            customInput.value = value;
            customInput.style.display = 'block';
        }
    }
}

function setupEditForm() {
    const form = document.getElementById('editFlightForm');
    if ( !form ) return;

    form.addEventListener('submit', async function (e) {
        e.preventDefault();

        const flightId = document.getElementById('flightId').value;
        const formData = new FormData(this);

        const status = getComboValue('status', 'status_custom');
        const meal = getComboValue('meal', 'meal_custom');
        const seatmap = getComboValue('seatmap', 'seatmap_custom');
        const boardingPass = getComboValue('boarding_pass_default', 'boarding_pass_custom');
        const routeType = document.getElementById('route_type')?.value || 'ptfs';

        const departureDateTime = new Date(formData.get('datetime'));
        const datetime = Math.floor(departureDateTime.getTime() / 1000);

        const arrivalDateTime = new Date(formData.get('arrival_time'));
        const arrival_time = Math.floor(arrivalDateTime.getTime() / 1000);

        const flightData = {
            flight_number: formData.get('flight_number'),
            departure: formData.get('departure'),
            arrival: formData.get('arrival'),
            datetime: datetime,
            arrival_time: arrival_time,
            status: status,
            seatmap: seatmap,
            aircraft: formData.get('aircraft'),
            meal: meal,
            pax_service: JSON.stringify(Array.from(document.querySelectorAll('input[name="services"]:checked'))
                                             .map(checkbox => checkbox.value)),
            boarding_pass_default: boardingPass,
            ptfs_departure: formData.get('ptfs_departure'),
            ptfs_arrival: formData.get('ptfs_arrival'),
            route_type: routeType
        };

        const updateBtn = document.getElementById('updateBtn');
        updateBtn.disabled = true;
        updateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Updating...';

        try {
            const response = await fetch(`/api/put/schedule/${flightId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
                },
                body: JSON.stringify(flightData)
            });

            if ( response.ok ) {
                showAlert('Flight updated successfully!', 'success');
            } else {
                const error = await response.json();
                showAlert('Failed to update flight: ' + (
                    error.error || 'Unknown error'
                ), 'error');
            }
        } catch ( error ) {
            console.error('Error updating flight:', error);
            showAlert('Error updating flight: ' + error.message, 'error');
        } finally {
            updateBtn.disabled = false;
            updateBtn.innerHTML = '<i class="fas fa-save"></i> Update Flight';
        }
    });

    const deleteBtn = document.getElementById('deleteBtn');
    if ( deleteBtn ) {
        deleteBtn.addEventListener('click', function () {
            const flightNumber = document.getElementById('flightNumber').value;
            document.getElementById('deleteFlightNumber').textContent = flightNumber;
            document.getElementById('deleteModal').style.display = 'flex';
        });
    }

    const closeModalBtn = document.querySelector('#deleteModal .modal-close');
    if ( closeModalBtn ) {
        closeModalBtn.addEventListener('click', closeDeleteModal);
    }

    const cancelDeleteBtn = document.getElementById('cancelDeleteBtn');
    if ( cancelDeleteBtn ) {
        cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    }

    const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
    if ( confirmDeleteBtn ) {
        confirmDeleteBtn.addEventListener('click', confirmDelete);
    }
}

function closeDeleteModal() {
    document.getElementById('deleteModal').style.display = 'none';
}

async function confirmDelete() {
    const flightId = document.getElementById('flightId').value;
    const deleteBtn = document.getElementById('confirmDeleteBtn');

    deleteBtn.disabled = true;
    deleteBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Deleting...';

    try {
        const response = await fetch(`/api/delete/schedule/${flightId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( response.ok ) {
            showAlert('Flight deleted successfully!', 'success');
            setTimeout(() => {
                window.location.href = '/admin/bookings';
            }, 1500);
        } else {
            const error = await response.json();
            showAlert('Failed to delete flight: ' + (
                error.error || 'Unknown error'
            ), 'error');
        }
    } catch ( error ) {
        console.error('Error deleting flight:', error);
        showAlert('Error deleting flight: ' + error.message, 'error');
    } finally {
        deleteBtn.disabled = false;
        deleteBtn.innerHTML = '<i class="fas fa-trash"></i> Delete Flight';
        closeDeleteModal();
    }
}


document.addEventListener('DOMContentLoaded', function () {
    loadConfigurations();
    setupComboInputs();
    setupPreview();

    const createForm = document.getElementById('createFlightForm');
    const editForm = document.getElementById('editFlightForm');

    if ( createForm ) {
        const now = new Date();
        const departureTime = new Date(now.getTime() + 60 * 60 * 1000);
        const arrivalTime = new Date(now.getTime() + 90 * 60 * 1000);

        document.getElementById('datetime').value = departureTime.toISOString().slice(0, 16);
        document.getElementById('arrival_time').value = arrivalTime.toISOString().slice(0, 16);
        document.getElementById('status').value = 'On time';
        document.getElementById('meal').value = 'Standard Meal Service';
        document.getElementById('route_type').value = 'ptfs';

        setupCreateForm();

    } else if ( editForm ) {
        const flightId = getFlightIdFromUrl();

        if ( !flightId ) {
            showAlert('No flight ID provided', 'error');
            return;
        }

        currentFlightId = flightId;
        setupEditForm();
        loadFlightData(flightId);
    }
});