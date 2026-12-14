let teamMembers = [];

async function loadTeamData() {
    try {
        const container = document.getElementById('teamContainer');
        container.innerHTML = `
            <div class="loading" style="grid-column: 1 / -1;">
                <i class="fas fa-spinner fa-spin"></i>
                <p>Loading team information...</p>
            </div>
        `;

        const response = await fetch('/api/get/about_us?group=team&active=true');
        if ( !response.ok ) {
            throw new Error('Failed to load team data');
        }

        teamMembers = await response.json();
        renderTeam();

    } catch ( error ) {
        console.error('Error loading team:', error);
        const container = document.getElementById('teamContainer');
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Unable to load team information</h3>
                <p>Please try again later.</p>
            </div>
        `;
    }
}

function renderTeam() {
    const container = document.getElementById('teamContainer');

    if ( teamMembers.length === 0 ) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-user-slash"></i>
                <h3>No team members found</h3>
                <p>No team members found.</p>
            </div>
        `;
        return;
    }

    const departmentFilter = document.getElementById('departmentFilter').value;
    const sortFilter = document.getElementById('sortFilter').value;

    let filteredMembers = [...teamMembers];

    if ( departmentFilter !== 'all' ) {
        filteredMembers = filteredMembers.filter(member =>
                                                     member.subgroup === departmentFilter
        );
    }

    filteredMembers.sort((a, b) => {
        if ( sortFilter === 'name' ) {
            return a.name.localeCompare(b.name);
        } else if ( sortFilter === 'experience' ) {
            return (
                       b.years_experience || 0
                   ) - (
                       a.years_experience || 0
                   );
        } else if ( sortFilter === 'position' ) {
            return (
                       a.display_order || 0
                   ) - (
                       b.display_order || 0
                   );
        }
        return 0;
    });

    if ( filteredMembers.length === 0 ) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-search"></i>
                <h3>No team members found</h3>
                <p>No team members found matching your filters.</p>
                <button onclick="resetFilters()" class="btn btn-secondary" style="margin-top: 1rem;">
                    <i class="fas fa-redo"></i> Reset Filters
                </button>
            </div>
        `;
        return;
    }

    container.innerHTML = filteredMembers.map(member => {
        const roleHtml = member.role ? `
            <div class="text-sm text-secondary mb-1">
                <i class="fas fa-star" style="color: var(--accent);"></i>
                <span>${member.role}</span>
            </div>
        ` : '';

        return `
        <div class="card">
            <div class="card-image" style="height: 200px; background: var(--bg-input); display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 1rem;">
                ${member.image ?
            `<img src="${member.image}" alt="${member.name}" style="width: 100%; height: 100%; object-fit: cover;">` :
            `<i class="fas fa-user" style="font-size: 4rem; color: var(--text-muted);"></i>`
        }
            </div>
            <div class="card-body">
                <h3 class="text-lg fw-600 mb-1">${member.name}</h3>
                <div class="text-sm text-secondary mb-1">
                    <i class="fas fa-briefcase" style="color: var(--accent);"></i>
                    <span>${member.position || 'Team Member'}</span>
                </div>
                ${roleHtml}
                <div class="grid grid-2 gap-1 mb-2" style="font-size: 0.85rem;">
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0; grid-column: 1 / -1;">
                        <span class="text-muted">Department:</span>
                        <span class="text-secondary">${getDepartmentLabel(member.subgroup)}</span>
                    </div>
                    ${member.years_experience ? `
                    <div class="flex-between" style="border-bottom: 1px solid var(--border); padding: 0.3rem 0; grid-column: 1 / -1;">
                        <span class="text-muted">Experience:</span>
                        <span class="text-secondary">${member.years_experience} years</span>
                    </div>
                    ` : ''}
                </div>
                ${member.description ? `
                    <div class="text-sm text-secondary" style="border-top: 1px solid var(--border); padding-top: 0.5rem; margin-top: 0.5rem;">
                        ${member.description}
                    </div>
                ` : ''}
                ${member.link ? `
                    <div class="mt-2">
                        <a href="${member.link}" target="_blank" class="btn btn-secondary btn-block">
                            <i class="fas fa-external-link-alt"></i> View Profile
                        </a>
                    </div>
                ` : ''}
            </div>
        </div>
    `;
    }).join('');
}

function getDepartmentLabel(department) {
    const departments = {
        'pilots': 'Flight Crew',
        'cabin': 'Cabin Crew',
        'operations': 'Operations',
        'maintenance': 'Maintenance',
        'management': 'Management',
        'support': 'Support Staff'
    };
    return departments[department] || department;
}

function resetFilters() {
    document.getElementById('departmentFilter').value = 'all';
    document.getElementById('sortFilter').value = 'name';
    renderTeam();
}

document.addEventListener('DOMContentLoaded', function () {
    loadTeamData();

    document.getElementById('departmentFilter').addEventListener('change', renderTeam);
    document.getElementById('sortFilter').addEventListener('change', renderTeam);
    document.getElementById('resetFilters').addEventListener('click', resetFilters);
});