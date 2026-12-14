let currentBookingId = null;
const modal = document.getElementById('bookingModal');
let qrScanner = null;
let qrScannerInitialized = false;

async function loadBookings(flightFilter = '') {
    const container = document.getElementById('bookingsContainer');
    container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Loading bookings...</p></div>';

    try {
        const url = flightFilter ?
            `/admin/api/bookings?flight_number=${encodeURIComponent(flightFilter)}` :
            '/admin/api/bookings';

        const response = await fetch(url, {
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            credentials: 'same-origin'
        });

        if ( response.status === 403 ) {
            container.innerHTML = '<div class="alert alert-error">Access denied. Admin privileges required.</div>';
            return;
        }

        if ( !response.ok ) {
            throw new Error('Failed to load bookings');
        }

        const bookings = await response.json();
        displayBookings(bookings);

    } catch ( error ) {
        console.error('Error loading bookings:', error);
        container.innerHTML = '<div class="alert alert-error">Error loading bookings: ' + error.message + '</div>';
    }
}

function displayBookings(bookings) {
    const container = document.getElementById('bookingsContainer');

    if ( bookings.length === 0 ) {
        container.innerHTML = '<div class="empty-state"><i class="fas fa-ticket-alt"></i><h3>No bookings found</h3></div>';
        return;
    }

    container.innerHTML = bookings.map(booking => {
        const statusKey = `booking_status_${booking.id}`;
        const noteKey = `booking_note_${booking.id}`;
        const savedStatus = localStorage.getItem(statusKey);
        const savedNote = localStorage.getItem(noteKey) || '';

        return `
        <div class="card mb-2" style="border-left: 3px solid var(--border);">
            <div class="flex-between flex-wrap gap-1 cursor-pointer" onclick="openBookingModal('${booking.id}')">
                <div class="flight-number fw-600">${booking.flight_number}</div>
                <div class="booking-id text-sm text-muted">ID: ${booking.id}</div>
            </div>
            <div class="booking-details grid grid-3 gap-1 mt-1 cursor-pointer" onclick="openBookingModal('${booking.id}')" style="font-size: 0.9rem;">
                <div class="booking-detail flex gap-1">
                    <span class="detail-label text-muted">Passenger:</span>
                    <span>${booking.passenger_name || booking.user_nickname}</span>
                </div>
                <div class="booking-detail flex gap-1">
                    <span class="detail-label text-muted">Seat:</span>
                    <span>${booking.seat} (${booking.serve_class})</span>
                </div>
                <div class="booking-detail flex gap-1">
                    <span class="detail-label text-muted">Status:</span>
                    <span class="${booking.valid ? 'text-success' : 'text-danger'}">
                        ${booking.valid ? 'Valid' : 'Invalid'}
                    </span>
                </div>
            </div>

            <div class="staff-controls flex flex-wrap gap-1 mt-2" style="border-top: 1px solid var(--border); padding-top: 0.5rem;">
                <div class="status-buttons flex gap-1">
                    <button type="button" class="btn btn-small ${savedStatus === 'checkedIn' ? 'btn-primary' : 'btn-secondary'}" onclick="toggleBookingStatus('${booking.id}', 'checkedIn', this)">Checked In</button>
                    <button type="button" class="btn btn-small ${savedStatus === 'boarded' ? 'btn-primary' : 'btn-secondary'}" onclick="toggleBookingStatus('${booking.id}', 'boarded', this)">Boarded</button>
                </div>
                <input type="text"
                       class="form-control"
                       style="flex: 1; min-width: 150px; padding: 0.3rem 0.6rem; font-size: 0.85rem;"
                       placeholder="Staff notes..."
                       value="${savedNote}"
                       oninput="setBookingNote('${booking.id}', this.value)">
            </div>
        </div>
        `;
    }).join('');
}

function toggleBookingStatus(bookingId, status, button) {
    const statusKey = `booking_status_${bookingId}`;
    const currentStatus = localStorage.getItem(statusKey);

    if ( currentStatus === status ) {
        button.classList.remove('btn-primary');
        button.classList.add('btn-secondary');
        localStorage.removeItem(statusKey);
    } else {
        const buttons = button.parentElement.querySelectorAll('.btn');
        buttons.forEach(btn => {
            btn.classList.remove('btn-primary');
            btn.classList.add('btn-secondary');
        });
        button.classList.remove('btn-secondary');
        button.classList.add('btn-primary');
        localStorage.setItem(statusKey, status);
    }
}

function setBookingNote(bookingId, note) {
    localStorage.setItem(`booking_note_${bookingId}`, note);
}

function displayBookingModal(booking) {
    const modalBody = document.getElementById('modalBody');

    const paxServices = booking.pax_services || [];
    let totalPrice = 0;
    let servicesHtml = '';

    if ( paxServices.length > 0 ) {
        servicesHtml = `
            <div class="form-group">
                <label class="text-sm fw-500">Selected Services:</label>
                <div class="services-list card" style="background: var(--bg-input);">
        `;

        paxServices.forEach(service => {
            const servicePrice = service.price || 0;
            totalPrice += servicePrice;
            servicesHtml += `
                    <div class="service-item flex-between" style="padding: 0.3rem 0; border-bottom: 1px solid var(--border);">
                        <span class="service-name">${service.name || 'Unnamed Service'}</span>
                        <span class="service-price text-accent fw-500">{{ CURRENCY_SYMBOL }}${servicePrice.toFixed(2)}</span>
                    </div>
            `;
        });

        servicesHtml += `
                </div>
            </div>
            <div class="form-group">
                <label class="text-sm fw-500">Total Services Price:</label>
                <input type="text" value="{{ CURRENCY_SYMBOL }}${totalPrice.toFixed(2)}" readonly class="form-control" style="color: var(--accent); font-weight: 600;">
            </div>
        `;
    } else {
        servicesHtml = `
            <div class="form-group">
                <label class="text-sm fw-500">Selected Services:</label>
                <div class="text-muted">No additional services selected</div>
            </div>
        `;
    }

    const statusKey = `booking_status_${booking.id}`;
    const noteKey = `booking_note_${booking.id}`;

    const savedStatus = localStorage.getItem(statusKey);
    const savedNote = localStorage.getItem(noteKey) || '';

    modalBody.innerHTML = `
    <form id="bookingForm">
        <div class="form-group">
            <label class="text-sm fw-500">Booking ID:</label>
            <input type="text" id="bookingId" class="form-control" value="${booking.id}" readonly>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Flight Number:</label>
            <input type="text" id="flightNumber" class="form-control" name="flight_number" value="${booking.flight_number}" readonly>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Passenger Name:</label>
            <input type="text" id="passengerName" class="form-control" name="passenger_name" value="${booking.passenger_name || ''}" placeholder="Enter passenger name">
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Seat:</label>
            <input type="text" id="seat" class="form-control" name="seat" value="${booking.seat}" required>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Class:</label>
            <select id="serveClass" class="form-control" name="serve_class" required>
                <option value="economy" ${booking.serve_class === 'economy' ? 'selected' : ''}>Economy</option>
                <option value="business" ${booking.serve_class === 'business' ? 'selected' : ''}>Business</option>
                <option value="first" ${booking.serve_class === 'first' ? 'selected' : ''}>First Class</option>
            </select>
        </div>

        ${servicesHtml}

        <div class="status-section card" style="background: var(--bg-input); margin-bottom: 1rem; padding: 1rem;">
            <div class="form-group">
                <label class="text-sm fw-500">Passenger Status:</label>
                <div class="status-buttons-modal flex gap-1 flex-wrap">
                    <button type="button" class="btn btn-small ${savedStatus === 'checkedIn' ? 'btn-primary' : 'btn-secondary'}" id="checkedInBtn">Checked In</button>
                    <button type="button" class="btn btn-small ${savedStatus === 'boarded' ? 'btn-primary' : 'btn-secondary'}" id="boardedBtn">Boarded</button>
                </div>
            </div>

            <div class="note-section">
                <label class="text-sm fw-500" for="noteInput">Staff Notes:</label>
                <input type="text"
                       class="form-control"
                       id="noteInput"
                       style="margin-top: 0.3rem;"
                       placeholder="Enter staff notes..."
                       value="${savedNote}">
            </div>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Boarding Pass:</label>
            <input type="text" id="boardingPass" class="form-control" name="boarding_pass" value="${booking.boarding_pass || ''}" placeholder="No boarding pass generated" readonly>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Flight Route:</label>
            <input type="text" class="form-control" value="${booking.departure || 'N/A'} → ${booking.arrival || 'N/A'}" readonly>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Flight Date:</label>
            <input type="text" class="form-control" value="${booking.flight_datetime ? new Date(booking.flight_datetime * 1000).toLocaleString() : 'N/A'}" readonly>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">User Info:</label>
            <input type="text" class="form-control" value="${booking.user_nickname || 'N/A'} (Virtual ID: ${booking.user_virtual_id || 'N/A'}) - ${booking.user_group || 'N/A'}" readonly>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Notes:</label>
            <textarea id="note" class="form-control" name="note" placeholder="Additional notes..." rows="2">${booking.note || ''}</textarea>
        </div>

        <div class="form-group">
            <label class="checkbox">
                <input type="checkbox" name="valid" ${booking.valid ? 'checked' : ''}>
                <span>Booking is Valid</span>
            </label>
        </div>

        <div class="form-group">
            <label class="text-sm fw-500">Created:</label>
            <input type="text" class="form-control" value="${new Date(booking.created_at * 1000).toLocaleString()}" readonly>
        </div>

        <div class="form-actions flex gap-1 flex-wrap" style="justify-content: flex-end;">
            <button type="button" class="btn btn-danger" onclick="deleteBooking()">
                <i class="fas fa-trash"></i> Delete Booking
            </button>
            <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
    </form>
    `;

    initializeModalStatusButtons(booking.id, savedStatus);

    document.getElementById('bookingForm').addEventListener('submit', saveBookingChanges);
    modal.classList.add('active');
}

function initializeModalStatusButtons(bookingId, savedStatus) {
    const checkedInBtn = document.getElementById('checkedInBtn');
    const boardedBtn = document.getElementById('boardedBtn');
    const noteInput = document.getElementById('noteInput');

    const statusKey = `booking_status_${bookingId}`;
    const noteKey = `booking_note_${bookingId}`;

    function toggleModalStatus(status, button) {
        const currentStatus = localStorage.getItem(statusKey);

        if ( currentStatus === status ) {
            button.classList.remove('btn-primary');
            button.classList.add('btn-secondary');
            localStorage.removeItem(statusKey);
        } else {
            checkedInBtn.classList.remove('btn-primary');
            checkedInBtn.classList.add('btn-secondary');
            boardedBtn.classList.remove('btn-primary');
            boardedBtn.classList.add('btn-secondary');
            button.classList.remove('btn-secondary');
            button.classList.add('btn-primary');
            localStorage.setItem(statusKey, status);
        }
    }

    if ( savedStatus ) {
        if ( savedStatus === 'checkedIn' ) {
            checkedInBtn.classList.remove('btn-secondary');
            checkedInBtn.classList.add('btn-primary');
        } else if ( savedStatus === 'boarded' ) {
            boardedBtn.classList.remove('btn-secondary');
            boardedBtn.classList.add('btn-primary');
        }
    }

    checkedInBtn.addEventListener('click', () => {
        toggleModalStatus('checkedIn', checkedInBtn);
    });

    boardedBtn.addEventListener('click', () => {
        toggleModalStatus('boarded', boardedBtn);
    });

    noteInput.addEventListener('input', () => {
        localStorage.setItem(noteKey, noteInput.value);
    });
}

function applyFilters() {
    const flightFilter = document.getElementById('flightFilter').value;
    loadBookings(flightFilter);
}

function clearFilters() {
    document.getElementById('flightFilter').value = '';
    loadBookings();
}

async function openBookingModal(bookingId) {
    currentBookingId = bookingId;

    try {
        const response = await fetch(`/admin/api/bookings/${bookingId}`);
        if ( !response.ok ) {
            throw new Error('Failed to load booking details');
        }

        const booking = await response.json();
        displayBookingModal(booking);

    } catch ( error ) {
        console.error('Error loading booking details:', error);
        alert('Error loading booking details: ' + error.message);
    }
}

async function saveBookingChanges(event) {
    event.preventDefault();

    const formData = new FormData(event.target);
    const data = {
        flight_number: formData.get('flight_number'),
        passenger_name: formData.get('passenger_name'),
        seat: formData.get('seat'),
        serve_class: formData.get('serve_class'),
        pax_service: formData.get('pax_service'),
        boarding_pass: formData.get('boarding_pass'),
        note: formData.get('note'),
        valid: formData.get('valid') === 'on'
    };

    try {
        const response = await fetch(`/admin/api/bookings/${currentBookingId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify(data)
        });

        if ( !response.ok ) {
            throw new Error('Failed to update booking');
        }

        closeModal();
        loadBookings();
        alert('Booking updated successfully!');

    } catch ( error ) {
        console.error('Error updating booking:', error);
        alert('Error updating booking: ' + error.message);
    }
}

function closeModal() {
    modal.classList.remove('active');
    currentBookingId = null;
}

async function deleteBooking() {
    if ( !currentBookingId ) {
        alert('No booking selected');
        return;
    }

    if ( !confirm(`Are you sure you want to delete booking #${currentBookingId}? This action cannot be undone.`) ) {
        return;
    }

    try {
        const response = await fetch(`/admin/api/delete/booking/${currentBookingId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( !response.ok ) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to delete booking');
        }

        closeModal();
        loadBookings();
        alert('Booking deleted successfully!');

    } catch ( error ) {
        console.error('Error deleting booking:', error);
        alert('Error deleting booking: ' + error.message);
    }
}

window.onclick = function (event) {
    if ( event.target === modal ) {
        closeModal();
    }
}

document.querySelector('.modal-close').onclick = closeModal;

// ============================================
// SCANNER
// ============================================

function openQrScanner() {
    const modal = document.getElementById('qrScannerModal');
    modal.classList.add('active');
    document.getElementById('qr-result').innerHTML = '';

    const readerElement = document.getElementById('qr-reader');
    readerElement.innerHTML = '';

    setTimeout(() => {
        initQrScanner();
    }, 300);
}

function closeQrScanner() {
    const modal = document.getElementById('qrScannerModal');
    modal.classList.remove('active');
    stopQrScanner();
    document.getElementById('qr-result').innerHTML = '';
}

async function stopQrScanner() {
    if ( qrScanner ) {
        try {
            await qrScanner.stop();
            await qrScanner.clear();
        } catch ( e ) {}
        qrScanner = null;
        qrScannerInitialized = false;
    }
}

async function initQrScanner() {
    await stopQrScanner();

    const readerElement = document.getElementById('qr-reader');
    if ( !readerElement ) return;
    readerElement.innerHTML = '';

    try {
        if ( typeof Html5Qrcode === 'undefined' ) {
            document.getElementById('qr-result').innerHTML =
                '<div class="alert alert-error">QR scanner library not loaded. Please refresh the page.</div>';
            return;
        }

        qrScanner = new Html5Qrcode("qr-reader", {
            formatsToSupport: [
                Html5QrcodeSupportedFormats.PDF_417
            ],
            verbose: false
        });
        qrScannerInitialized = true;

        const config = {
            fps: 10,
            qrbox: (w, h) => (
                {
                    width: Math.floor(w * 0.9),
                    height: Math.floor(h * 0.45)
                }
            ),
            aspectRatio: 1.0,
            experimentalFeatures: {
                useBarCodeDetectorIfSupported: true
            }
        };

        await qrScanner.start(
            { facingMode: "environment" },
            config,
            onQrScanSuccess,
            onQrScanError
        );
    } catch ( error ) {
        console.error('Failed to start QR scanner:', error);
        document.getElementById('qr-result').innerHTML =
            `<div class="alert alert-error">Failed to start camera: ${error.message}</div>`;
    }
}

async function onQrScanSuccess(decodedText) {
    await stopQrScanner();

    const resultDiv = document.getElementById('qr-result');
    resultDiv.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Обработка...</div>';

    try {
        const response = await fetch('/api/qr/scan', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify({ qr_data: decodedText })
        });

        const data = await response.json();

        if ( !response.ok || data.error ) {
            let errorMsg = data.error || 'Unknown error';
            if ( data.expected && data.got ) {
                errorMsg += `<br>Expected: <b>${data.expected}</b><br>Got: <b>${data.got}</b>`;
            }
            resultDiv.innerHTML = `<div class="alert alert-error">${errorMsg}</div>`;
            setTimeout(() => {
                if ( document.getElementById('qrScannerModal').classList.contains('active') ) {
                    initQrScanner();
                }
            }, 3000);
            return;
        }

        let html = `
            <div class="alert alert-success">
                <strong>✅ Booking #${data.booking_id}</strong>
            </div>
            <div class="booking-details grid grid-2 gap-1" style="padding: 0.5rem 0; margin: 0;">
                <div><strong class="text-secondary">Flight:</strong> ${data.flight_number}</div>
                <div><strong class="text-secondary">Passenger:</strong> ${data.passenger_name || 'N/A'}</div>
                <div><strong class="text-secondary">Seat:</strong> ${data.seat} (${data.serve_class})</div>
                <div><strong class="text-secondary">Route:</strong> ${data.departure || 'N/A'} → ${data.arrival || 'N/A'}</div>
                <div><strong class="text-secondary">Status:</strong> ${data.valid ? '✅ Valid' : '❌ Invalid'}</div>
                <div><strong class="text-secondary">Admin:</strong> ${data.is_admin ? '✅ Yes' : '❌ No'}</div>
            </div>
        `;

        if ( data.was_invalid ) {
            html += `<div class="alert alert-success" style="margin-top:1rem;">✅ Booking marked as VALID!</div>`;
        } else if ( data.valid ) {
            html += `<div class="alert alert-info" style="margin-top:1rem;">ℹ️ Booking was valid already.</div>`;
        }

        resultDiv.innerHTML = html;

        loadBookings();

        setTimeout(() => {
            if ( document.getElementById('qrScannerModal').classList.contains('active') ) {
                initQrScanner();
            }
        }, 5000);

    } catch ( error ) {
        console.error('QR scan error:', error);
        resultDiv.innerHTML = `<div class="alert alert-error">Error processing QR: ${error.message}</div>`;
        setTimeout(() => {
            if ( document.getElementById('qrScannerModal').classList.contains('active') ) {
                initQrScanner();
            }
        }, 2000);
    }
}

function onQrScanError(error) {}

async function uploadQrImage(event) {
    const file = event.target.files[0];
    if ( !file ) return;

    event.target.value = '';

    await stopQrScanner();

    const resultDiv = document.getElementById('qr-result');
    resultDiv.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Decoding...</div>';

    try {
        if ( typeof Html5Qrcode === 'undefined' ) {
            resultDiv.innerHTML = '<div class="alert alert-error">QR scanner library not loaded. Please refresh the page.</div>';
            return;
        }

        const tempScanner = new Html5Qrcode("qr-reader", {
            formatsToSupport: [
                Html5QrcodeSupportedFormats.PDF_417
            ],
            verbose: false
        });

        let decodedText;
        try {
            decodedText = await tempScanner.scanFile(file, true);
        } finally {
            try { await tempScanner.clear(); } catch ( e ) {}
        }

        if ( !decodedText ) {
            throw new Error('Barcode not found');
        }

        await onQrScanSuccess(decodedText);

    } catch ( error ) {
        console.error('QR decode error:', error);
        resultDiv.innerHTML = `<div class="alert alert-error">Failed to decode: ${error.message || error}</div>`;

        setTimeout(() => {
            if ( document.getElementById('qrScannerModal').classList.contains('active') ) {
                initQrScanner();
            }
        }, 2000);
    }
}

function initQrModalListeners() {
    const modal = document.getElementById('qrScannerModal');
    if ( !modal ) return;

    const closeBtn = modal.querySelector('.modal-close');
    if ( closeBtn ) {
        closeBtn.onclick = closeQrScanner;
    }

    modal.onclick = function (e) {
        if ( e.target === modal ) {
            closeQrScanner();
        }
    };

    document.addEventListener('keydown', function (e) {
        if ( e.key === 'Escape' && modal.classList.contains('active') ) {
            closeQrScanner();
        }
    });
}

document.addEventListener('DOMContentLoaded', function () {
    loadBookings();
    initQrModalListeners();
});