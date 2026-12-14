const CURRENCY = typeof CURRENCY_SYMBOL !== 'undefined' ? CURRENCY_SYMBOL : '$';

function formatFlightDate(timestamp) {
    if ( !timestamp ) return 'Unknown';
    const date = new Date(timestamp * 1000);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}.${month}.${year} ${hours}:${minutes}`;
}

async function loadAllBookings() {
    const activeContainer = document.getElementById('activeBookingsList');
    const archivedContainer = document.getElementById('archivedBookingsList');

    try {
        const [activeRes, archivedRes] = await Promise.all([
                                                               fetch('/api/get/user-bookings', { credentials: 'same-origin' }),
                                                               fetch('/api/get/archived-bookings', { credentials: 'same-origin' })
                                                           ]);

        if ( activeRes.status === 401 || archivedRes.status === 401 ) {
            window.location.href = '/login?safe_redirect=/my-bookings';
            return;
        }

        const activeBookings = activeRes.ok ? await activeRes.json() : [];
        const archivedBookings = archivedRes.ok ? await archivedRes.json() : [];

        renderBookingCards(activeContainer, activeBookings, false);
        renderBookingCards(archivedContainer, archivedBookings, true);
    } catch ( error ) {
        console.error('Error loading bookings:', error);
        if ( activeContainer ) {
            activeContainer.innerHTML = '<div class="alert alert-error" style="grid-column: 1 / -1;">Failed to load active bookings.</div>';
        }
        if ( archivedContainer ) {
            archivedContainer.innerHTML = '<div class="alert alert-error" style="grid-column: 1 / -1;">Failed to load archived flights.</div>';
        }
    }
}

function renderBookingCards(container, bookings, isArchived) {
    if ( !container ) return;

    if ( !Array.isArray(bookings) || bookings.length === 0 ) {
        container.innerHTML = `
			<div class="empty-state" style="grid-column: 1 / -1;">
				<i class="fas fa-plane-slash"></i>
				<h3>${isArchived ? 'No archived flights yet' : 'No active bookings'}</h3>
			</div>
		`;
        return;
    }

    container.innerHTML = bookings.map(booking => {
        const bpStyle = booking.boarding_pass || 'default';
        const statusText = isArchived ? 'Archived' : (
            booking.flight_status || 'Scheduled'
        );
        const badgeClass = isArchived ? 'badge-info' : 'badge-accent';

        let actionButtons = `
			<button class="btn btn-primary btn-small" onclick="openBoardingPass('${booking.id}', '${bpStyle}')">
				<i class="fas fa-qrcode"></i> Boarding Pass
			</button>
		`;

        if ( !isArchived && booking.can_modify ) {
            actionButtons += `
				<a href="/book?booking_id=${booking.id}" class="btn btn-secondary btn-small">
					<i class="fas fa-edit"></i> Edit
				</a>
				<button class="btn btn-danger btn-small" onclick="cancelBooking('${booking.id}')">
					<i class="fas fa-trash"></i> Cancel
				</button>
			`;
        }

        return `
			<div class="card card-booking">
				<div class="flex-between mb-1">
					<span class="fw-700 text-lg">Flight ${booking.flight_number}</span>
					<span class="badge ${badgeClass}">${statusText}</span>
				</div>
				<div class="flex-between mb-2">
					<div>
						<div class="fw-600">${booking.flight_departure}</div>
						<div class="text-xs text-muted">Departure</div>
					</div>
					<div class="flight-arrow"><i class="fas fa-plane"></i></div>
					<div class="text-right">
						<div class="fw-600">${booking.flight_arrival}</div>
						<div class="text-xs text-muted">Arrival</div>
					</div>
				</div>
				<div class="text-sm text-secondary mb-2">
					<div><strong>Passenger:</strong> ${booking.passenger_name}</div>
					<div><strong>Date:</strong> ${formatFlightDate(booking.flight_datetime)}</div>
					<div><strong>Seat:</strong> ${booking.seat} (${booking.serve_class})</div>
					<div><strong>PNR:</strong> ${booking.id}</div>
				</div>
				<div class="flex flex-wrap gap-1 mt-2" style="border-top: 1px solid var(--border); padding-top: 0.75rem;">
					${actionButtons}
				</div>
			</div>
		`;
    }).join('');
}

function openBoardingPass(bookingId, style) {
    const modal = document.getElementById('boardingPassModal');
    const body = document.getElementById('boardingPassModalBody');
    const footer = document.getElementById('boardingPassModalFooter');
    if ( !modal || !body || !footer ) return;

    modal.classList.add('active');
    body.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Loading boarding pass...</p></div>';
    footer.innerHTML = '';

    const pngUrl = `/api/get/boarding_pass/${bookingId}/${style}`;
    const pdfUrl = `/api/get/boarding_pass_pdf/${bookingId}/${style}`;

    body.innerHTML = `<img src="${pngUrl}" alt="Boarding Pass" style="max-width: 100%; border-radius: 8px;" />`;
    footer.innerHTML = `
		<a href="${pngUrl}" download="boarding-pass-${bookingId}.png" class="btn btn-secondary btn-small">
			<i class="fas fa-image"></i> Download PNG
		</a>
		<a href="${pdfUrl}" download="boarding-pass-${bookingId}.pdf" class="btn btn-primary btn-small">
			<i class="fas fa-file-pdf"></i> Download PDF
		</a>
	`;
}

function closeBoardingPassModal() {
    const modal = document.getElementById('boardingPassModal');
    if ( modal ) modal.classList.remove('active');
}

async function cancelBooking(bookingId) {
    if ( !confirm('Are you sure you want to cancel this booking?') ) return;

    try {
        const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';
        const response = await fetch(`/api/delete/booking/${bookingId}`, {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: {
                'X-CSRFToken': csrfToken
            }
        });

        if ( response.ok ) {
            loadAllBookings();
        } else {
            const data = await response.json();
            alert(data.error || 'Failed to cancel booking');
        }
    } catch ( error ) {
        console.error('Error cancelling booking:', error);
        alert('Failed to cancel booking');
    }
}

if ( document.readyState === 'loading' ) {
    document.addEventListener('DOMContentLoaded', loadAllBookings);
} else {
    loadAllBookings();
}
