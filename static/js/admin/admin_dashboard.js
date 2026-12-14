function goToEditFlight() {
    const flightNumber = document.getElementById('flightNumberInput').value.trim();
    if ( !flightNumber ) {
        alert('Please enter a flight number');
        return;
    }
    window.location.href = `/admin/edit_flight?id=${encodeURIComponent(flightNumber)}`;
}

document.addEventListener('DOMContentLoaded', function () {
    const input = document.getElementById('flightNumberInput');
    if ( input ) {
        input.addEventListener('keypress', function (e) {
            if ( e.key === 'Enter' ) {
                goToEditFlight();
            }
        });
    }
});