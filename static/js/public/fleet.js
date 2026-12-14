let aircraftList = [];

async function loadFleetData() {
    try {
        const container = document.getElementById('fleetContainer');
        container.innerHTML = `
            <div class="loading" style="grid-column: 1 / -1;">
                <i class="fas fa-spinner fa-spin"></i>
                <p>Loading fleet information...</p>
            </div>
        `;

        const response = await fetch('/api/get/about_us?group=fleet&active=true');
        if ( !response.ok ) {
            throw new Error('Failed to load fleet data');
        }

        aircraftList = await response.json();
        renderFleet();

    } catch ( error ) {
        console.error('Error loading fleet:', error);
        const container = document.getElementById('fleetContainer');
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Unable to load fleet information</h3>
                <p>Please try again later.</p>
            </div>
        `;
    }
}

function renderFleet() {
    const container = document.getElementById('fleetContainer');

    if ( aircraftList.length === 0 ) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-plane-slash"></i>
                <h3>No aircraft found</h3>
                <p>No aircraft found in our fleet.</p>
            </div>
        `;
        return;
    }

    const typeFilter = document.getElementById('typeFilter').value;
    const statusFilter = document.getElementById('statusFilter').value;

    let filteredAircraft = aircraftList;

    if ( typeFilter !== 'all' ) {
        filteredAircraft = filteredAircraft.filter(aircraft =>
                                                       aircraft.fleet_type === typeFilter
        );
    }

    if ( statusFilter !== 'all' ) {
        if ( statusFilter === 'active' ) {
            filteredAircraft = filteredAircraft.filter(aircraft => aircraft.is_active);
        } else if ( statusFilter === 'maintenance' ) {
            filteredAircraft = filteredAircraft.filter(aircraft => !aircraft.is_active);
        }
    }

    if ( filteredAircraft.length === 0 ) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-search"></i>
                <h3>No aircraft found</h3>
                <p>No aircraft found matching your filters.</p>
                <button onclick="resetFilters()" class="btn btn-secondary" style="margin-top: 1rem;">
                    <i class="fas fa-redo"></i> Reset Filters
                </button>
            </div>
        `;
        return;
    }

    filteredAircraft.sort((a, b) => (
                                        a.display_order || 0
                                    ) - (
                                        b.display_order || 0
                                    ));

    container.innerHTML = filteredAircraft.map(aircraft => {
        const statusClass = aircraft.is_active ? 'badge-active' : 'badge-inactive';
        const statusText = aircraft.is_active ? 'Active' : 'Maintenance';

        return `
        <div class="card">
            <div class="card-image" style="height: 200px; background: var(--bg-input); display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 1rem;">
                ${aircraft.image ?
            `<img src="${aircraft.image}" alt="${aircraft.name}" style="width: 100%; height: 100%; object-fit: cover;">` :
            `<i class="fas fa-plane" style="font-size: 4rem; color: var(--text-muted);"></i>`
        }
            </div>
            <div class="card-body">
                <h3 class="text-lg fw-600 mb-1">${aircraft.name}</h3>
                <div class="text-sm text-secondary mb-2">
                    <i class="fas fa-hashtag"></i>
                    <span>${aircraft.registration_number || 'N/A'}</span>
                </div>
                <div class="grid grid-2 gap-1 mb-2" style="font-size: 0.85rem;">
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0;">
                        <span class="text-muted">Type:</span>
                        <span class="text-secondary">${getAircraftTypeLabel(aircraft.fleet_type)}</span>
                    </div>
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0;">
                        <span class="text-muted">Capacity:</span>
                        <span class="text-secondary">${aircraft.capacity ? aircraft.capacity + ' passengers' : 'N/A'}</span>
                    </div>
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0; grid-column: 1 / -1;">
                        <span class="text-muted">First Flight:</span>
                        <span class="text-secondary">${aircraft.first_flight || 'N/A'}</span>
                    </div>
                </div>
                ${aircraft.description ? `
                    <div class="text-sm text-secondary" style="border-top: 1px solid var(--border); padding-top: 0.5rem; margin-top: 0.5rem;">
                        ${aircraft.description}
                    </div>
                ` : ''}
                <div class="mt-2">
                    <span class="badge ${statusClass}">${statusText}</span>
                </div>
            </div>
        </div>
    `;
    }).join('');
}

function getAircraftTypeLabel(type) {
    const types = {
        'narrow-body': 'Narrow-Body',
        'wide-body': 'Wide-Body',
        'regional': 'Regional',
        'cargo': 'Cargo'
    };
    return types[type] || type;
}

function resetFilters() {
    document.getElementById('typeFilter').value = 'all';
    document.getElementById('statusFilter').value = 'all';
    renderFleet();
}

document.addEventListener('DOMContentLoaded', function () {
    loadFleetData();

    document.getElementById('typeFilter').addEventListener('change', renderFleet);
    document.getElementById('statusFilter').addEventListener('change', renderFleet);
    document.getElementById('resetFilters').addEventListener('click', resetFilters);
});