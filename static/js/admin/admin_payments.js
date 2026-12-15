let currentBooking = null;
let currentUser = null;

async function loadBookingInfo() {
    const bookingId = document.getElementById('bookingId').value;
    if ( !bookingId ) {
        alert('Please enter booking ID');
        return;
    }

    try {
        const response = await fetch(`/admin/api/bookings/${bookingId}`);
        if ( !response.ok ) {
            throw new Error('Booking not found');
        }

        currentBooking = await response.json();
        displayBookingInfo(currentBooking);

        const servicesTotal = currentBooking.pax_services.reduce((total, service) => total + (
            parseFloat(service.price) || 0
        ), 0);
        document.getElementById('paymentAmount').value = servicesTotal.toFixed(2);
        document.getElementById('paymentDescription').value = `Payment for booking ${bookingId} - Services`;

    } catch ( error ) {
        console.error('Error loading booking:', error);
        alert('Error loading booking: ' + error.message);
    }
}

function displayBookingInfo(booking) {
    document.getElementById('bookingInfo').style.display = 'block';
    document.getElementById('infoFlight').textContent = booking.flight_number;
    document.getElementById('infoPassenger').textContent = booking.passenger_name || booking.user_nickname;
    document.getElementById('infoSeat').textContent = `${booking.seat} (${booking.serve_class})`;

    const servicesTotal = booking.pax_services.reduce((total, service) => total + (
        parseFloat(service.price) || 0
    ), 0);
    document.getElementById('infoServicesTotal').textContent = `${CURRENCY_SYMBOL}${servicesTotal.toFixed(2)}`;
}

async function loadUserInfo() {
    const identifier = document.getElementById('userIdentifier').value;
    if ( !identifier ) {
        alert('Please enter user identifier');
        return;
    }

    try {
        let response = await fetch(`/api/get/users/virtual/${identifier}`);
        if ( !response.ok ) {
            response = await fetch(`/api/get/user/${identifier}`);
            if ( !response.ok ) {
                throw new Error('User not found');
            }
        }

        currentUser = await response.json();
        displayUserInfo(currentUser);

    } catch ( error ) {
        console.error('Error loading user:', error);
        alert('Error loading user: ' + error.message);
    }
}

function displayUserInfo(user) {
    document.getElementById('userInfo').style.display = 'block';
    document.getElementById('infoNickname').textContent = user.nickname;
    document.getElementById('infoMiles').textContent = user.miles || 0;
}

async function processBookingPayment() {
    if ( !currentBooking ) {
        alert('Please load booking first');
        return;
    }

    const amount = parseFloat(document.getElementById('paymentAmount').value);
    const description = document.getElementById('paymentDescription').value;

    if ( isNaN(amount) || amount <= 0 ) {
        alert('Please enter valid positive amount');
        return;
    }

    if ( !description ) {
        alert('Please enter description');
        return;
    }

    try {
        const response = await fetch('/api/post/transaction', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify({
                                     user_id: currentBooking.user_id,
                                     booking_id: currentBooking.id,
                                     amount: -amount,
                                     description: description,
                                     type: 'booking_payment'
                                 })
        });

        const result = await response.json();

        if ( !response.ok ) {
            throw new Error(result.error || 'Failed to process payment');
        }

        alert('Booking payment processed successfully!');
        resetForms();

    } catch ( error ) {
        console.error('Error processing payment:', error);
        alert('Error processing payment: ' + error.message);
    }
}

async function processUserPayment() {
    if ( !currentUser ) {
        alert('Please load user first');
        return;
    }

    const amount = parseFloat(document.getElementById('userAmount').value);
    const description = document.getElementById('userDescription').value;

    if ( isNaN(amount) || amount === 0 ) {
        alert('Please enter valid non-zero amount');
        return;
    }

    if ( !description ) {
        alert('Please enter description');
        return;
    }

    try {
        const transactionType = amount > 0 ? 'payment' : 'withdrawal';

        const response = await fetch('/api/post/transaction', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify({
                                     user_id: currentUser.id,
                                     amount: amount,
                                     description: description,
                                     type: transactionType
                                 })
        });

        const result = await response.json();

        if ( !response.ok ) {
            throw new Error(result.error || 'Failed to process transaction');
        }

        alert('Transaction processed successfully!');
        resetForms();

    } catch ( error ) {
        console.error('Error processing transaction:', error);
        alert('Error processing transaction: ' + error.message);
    }
}

async function processMassPayment() {
    const flightNumber = document.getElementById('flightNumber').value.trim();
    const amount = parseFloat(document.getElementById('massAmount').value);
    const description = document.getElementById('massDescription').value.trim();
    const adminPassword = prompt('Please enter your admin password to confirm mass payment:');

    if ( !adminPassword ) {
        alert('Admin password required for mass payment');
        return;
    }

    if ( !flightNumber ) {
        alert('Please enter flight number');
        return;
    }

    if ( isNaN(amount) || amount === 0 ) {
        alert('Please enter valid non-zero amount');
        return;
    }

    if ( !description ) {
        alert('Please enter description');
        return;
    }

    const actionType = amount > 0 ? 'payment' : 'withdrawal';

    if ( !confirm(`Process ${CURRENCY_SYMBOL}${Math.abs(amount).toFixed(2)} ${actionType} for all valid bookings on flight ${flightNumber}?\nThis action cannot be undone.`) ) {
        return;
    }

    try {
        const processBtn = document.querySelector('.mass-btn');
        const originalText = processBtn.innerHTML;
        processBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
        processBtn.disabled = true;

        const response = await fetch('/admin/api/payments/mass', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify({
                                     flight_number: flightNumber,
                                     amount: amount,
                                     description: description,
                                     admin_password: adminPassword
                                 })
        });

        const result = await response.json();

        if ( response.ok ) {
            alert(`Mass ${actionType} completed!\nProcessed: ${result.processed}\nErrors: ${result.errors}\nOperation ID: ${result.operation_id}`);
            if ( result.processed > 0 ) {
                resetForms();
            }
        } else {
            alert('Error: ' + (
                result.error || 'Failed to process mass payment'
            ));
        }

    } catch ( error ) {
        console.error('Mass payment error:', error);
        alert('Error processing mass payment: ' + error.message);
    } finally {
        const processBtn = document.querySelector('.mass-btn');
        processBtn.innerHTML = '<i class="fas fa-users"></i> Process Mass Payment';
        processBtn.disabled = false;
    }
}

async function loadUserTransactions() {
    const userId = document.getElementById('searchUserId').value.trim();
    if ( !userId ) {
        alert('Please enter user ID');
        return;
    }

    try {
        const container = document.getElementById('transactionsList');
        container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Loading transactions...</p></div>';

        const response = await fetch(`/api/get/transactions/user/${userId}`);

        if ( !response.ok ) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to load transactions');
        }

        const transactions = await response.json();
        displayTransactions(transactions);

    } catch ( error ) {
        console.error('Error loading transactions:', error);
        const container = document.getElementById('transactionsList');
        container.innerHTML = `<div class="alert alert-error">Error: ${error.message}</div>`;
    }
}

function displayTransactions(transactions) {
    const container = document.getElementById('transactionsList');

    if ( transactions.length === 0 ) {
        container.innerHTML = '<div class="empty-state"><i class="fas fa-receipt"></i><h3>No transactions found</h3></div>';
        return;
    }

    container.innerHTML = transactions.map(transaction => {
        const amount = parseFloat(transaction.amount);

        return `
        <div class="transaction-item card mb-1" style="border-left: 3px solid ${amount >= 0 ? 'var(--success)' : 'var(--danger)'};">
            <div class="transaction-header flex-between flex-wrap gap-1">
                <div class="transaction-amount text-lg fw-600 ${amount >= 0 ? 'text-success' : 'text-danger'}">
                    ${amount >= 0 ? '+' : ''}${CURRENCY_SYMBOL}${amount.toFixed(2)}
                </div>
                <div class="transaction-date text-muted text-sm">${transaction.created_at_formatted}</div>
            </div>
            <div class="transaction-details grid grid-3 gap-1 mt-1" style="font-size: 0.9rem;">
                <div class="transaction-detail flex gap-1">
                    <span class="detail-label text-muted">Description:</span>
                    <span>${transaction.description}</span>
                </div>
                <div class="transaction-detail flex gap-1">
                    <span class="detail-label text-muted">Type:</span>
                    <span>${transaction.type}</span>
                </div>
                <div class="transaction-detail flex gap-1">
                    <span class="detail-label text-muted">Booking ID:</span>
                    <span>${transaction.booking_id || 'N/A'}</span>
                </div>
                <div class="transaction-detail flex gap-1">
                    <span class="detail-label text-muted">Admin:</span>
                    <span>${transaction.admin_nickname}</span>
                </div>
            </div>
        </div>
        `;
    }).join('');
}

function resetForms() {
    document.getElementById('bookingInfo').style.display = 'none';
    document.getElementById('userInfo').style.display = 'none';
    currentBooking = null;
    currentUser = null;
    document.querySelectorAll('input').forEach(input => {
        if ( input.type !== 'button' ) input.value = '';
    });
}