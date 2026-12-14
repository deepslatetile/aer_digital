let partnersList = [];

async function loadPartnersData() {
    try {
        const container = document.getElementById('partnersContainer');
        container.innerHTML = `
            <div class="loading" style="grid-column: 1 / -1;">
                <i class="fas fa-spinner fa-spin"></i>
                <p>Loading partners information...</p>
            </div>
        `;

        const response = await fetch('/api/get/about_us?group=partners&active=true');
        if ( !response.ok ) {
            throw new Error('Failed to load partners data');
        }

        partnersList = await response.json();
        renderPartners();

    } catch ( error ) {
        console.error('Error loading partners:', error);
        const container = document.getElementById('partnersContainer');
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Unable to load partners information</h3>
                <p>Please try again later.</p>
            </div>
        `;
    }
}

function renderPartners() {
    const container = document.getElementById('partnersContainer');

    if ( partnersList.length === 0 ) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-handshake-slash"></i>
                <h3>No partners found</h3>
                <p>No partners found.</p>
            </div>
        `;
        return;
    }

    const typeFilter = document.getElementById('typeFilter').value;

    let filteredPartners = partnersList;

    if ( typeFilter !== 'all' ) {
        filteredPartners = filteredPartners.filter(partner =>
                                                       partner.subgroup === typeFilter
        );
    }

    if ( filteredPartners.length === 0 ) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-search"></i>
                <h3>No partners found</h3>
                <p>No partners found matching your filters.</p>
                <button onclick="resetFilters()" class="btn btn-secondary" style="margin-top: 1rem;">
                    <i class="fas fa-redo"></i> Reset Filters
                </button>
            </div>
        `;
        return;
    }

    filteredPartners.sort((a, b) => (
                                        a.display_order || 0
                                    ) - (
                                        b.display_order || 0
                                    ));

    container.innerHTML = filteredPartners.map(partner => `
        <div class="card">
            <div class="card-image" style="height: 160px; background: var(--bg-input); display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 1rem;">
                ${partner.image ?
        `<img src="${partner.image}" alt="${partner.name}" style="width: 100%; height: 100%; object-fit: cover;">` :
        `<i class="fas fa-building" style="font-size: 4rem; color: var(--text-muted);"></i>`
    }
            </div>
            <div class="card-body">
                <h3 class="text-lg fw-600 mb-1">${partner.name}</h3>
                <div class="text-sm text-secondary mb-2">
                    <i class="fas fa-tag" style="color: var(--accent);"></i>
                    <span>${getPartnerTypeLabel(partner.subgroup)}</span>
                </div>
                <div class="grid grid-2 gap-1 mb-2" style="font-size: 0.85rem;">
                    ${partner.role ? `
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0; grid-column: 1 / -1;">
                        <span class="text-muted">Partnership:</span>
                        <span class="text-secondary">${partner.role}</span>
                    </div>
                    ` : ''}
                    ${partner.years_experience ? `
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0; grid-column: 1 / -1;">
                        <span class="text-muted">Since:</span>
                        <span class="text-secondary">${partner.years_experience}</span>
                    </div>
                    ` : ''}
                    ${partner.registration_number ? `
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0; grid-column: 1 / -1;">
                        <span class="text-muted">Website:</span>
                        <span class="text-secondary"><a href="${partner.registration_number}" target="_blank">${partner.registration_number}</a></span>
                    </div>
                    ` : ''}
                </div>
                ${partner.description ? `
                    <div class="text-sm text-secondary" style="border-top: 1px solid var(--border); padding-top: 0.5rem; margin-top: 0.5rem;">
                        ${partner.description}
                    </div>
                ` : ''}
                ${partner.link ? `
                    <div class="mt-2">
                        <a href="${partner.link}" target="_blank" class="btn btn-secondary btn-block">
                            <i class="fas fa-external-link-alt"></i> Learn More
                        </a>
                    </div>
                ` : ''}
            </div>
        </div>
    `).join('');
}

function getPartnerTypeLabel(type) {
    const types = {
        'airline': 'Airline',
        'catering': 'Catering',
        'maintenance': 'Maintenance',
        'technology': 'Technology',
        'ground_handling': 'Ground Handling',
        'other': 'Other'
    };
    return types[type] || type;
}

function resetFilters() {
    document.getElementById('typeFilter').value = 'all';
    renderPartners();
}

document.addEventListener('DOMContentLoaded', function () {
    loadPartnersData();

    document.getElementById('typeFilter').addEventListener('change', renderPartners);
    document.getElementById('resetFilters').addEventListener('click', resetFilters);
});