let partnersData = [];
let currentPartnerId = null;

const modal = document.getElementById('partnerModal');
const modalTitle = document.getElementById('modalTitle');
const partnerForm = document.getElementById('partnerForm');
const closeBtn = document.querySelector('.modal-close');
const cancelBtn = document.getElementById('cancelPartnerBtn');

function showAlert(message, type) {
    const alertsContainer = document.getElementById('adminAlerts');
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

async function loadPartnersData() {
    try {
        const response = await fetch('/api/get/about_us?group=partners');
        if ( !response.ok ) throw new Error('Failed to load partners data');

        partnersData = await response.json();
        renderPartnersTable();

    } catch ( error ) {
        console.error('Error loading partners:', error);
        showAlert('Failed to load partners data: ' + error.message, 'error');
    }
}

function renderPartnersTable() {
    const tbody = document.getElementById('partnersTableBody');

    if ( partnersData.length === 0 ) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="loading-cell text-center">
                    <i class="fas fa-handshake-slash"></i>
                    <p class="text-muted">No partners found. Add your first partner!</p>
                </td>
            </tr>
        `;
        return;
    }

    partnersData.sort((a, b) => (
                                    a.display_order || 0
                                ) - (
                                    b.display_order || 0
                                ));

    tbody.innerHTML = partnersData.map(partner => `
        <tr>
            <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                    ${partner.image ?
        `<img src="${partner.image}" alt="${partner.name}" style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--bg-input);">` :
        `<div style="width: 40px; height: 40px; border-radius: 50%; background: var(--bg-input); display: flex; align-items: center; justify-content: center; color: var(--text-muted);"><i class="fas fa-building"></i></div>`
    }
                    <span>${partner.name}</span>
                </div>
            </td>
            <td><span class="badge badge-accent">${getPartnerTypeLabel(partner.subgroup)}</span></td>
            <td>${partner.role || 'N/A'}</td>
            <td>${partner.years_experience || 'N/A'}</td>
            <td>
                <span class="badge ${partner.is_active ? 'badge-active' : 'badge-inactive'}">
                    ${partner.is_active ? 'Active' : 'Inactive'}
                </span>
            </td>
            <td>
                <div class="action-buttons flex gap-1">
                    <button onclick="editPartner(${partner.id})" class="btn btn-info btn-small btn-edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="togglePartnerStatus(${partner.id}, ${partner.is_active})"
                            class="btn btn-small btn-toggle ${partner.is_active ? '' : 'inactive'}">
                        <i class="fas fa-power-off"></i>
                    </button>
                    <button onclick="deletePartner(${partner.id})" class="btn btn-danger btn-small btn-delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        </tr>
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

function openModal(isEdit = false) {
    modal.style.display = 'flex';
    modalTitle.textContent = isEdit ? 'Edit Partner' : 'Add New Partner';
    document.body.style.overflow = 'hidden';
}

function closeModal() {
    modal.style.display = 'none';
    currentPartnerId = null;
    partnerForm.reset();
    document.body.style.overflow = 'auto';
}

function editPartner(id) {
    const partner = partnersData.find(p => p.id === id);
    if ( !partner ) return;

    currentPartnerId = id;

    document.getElementById('partnerId').value = partner.id;
    document.getElementById('partnerName').value = partner.name || '';
    document.getElementById('partnerType').value = partner.subgroup || '';
    document.getElementById('partnerRole').value = partner.role || '';
    document.getElementById('partnerSince').value = partner.years_experience || '';
    document.getElementById('partnerWebsite').value = partner.registration_number || '';
    document.getElementById('displayOrder').value = partner.display_order || 0;
    document.getElementById('partnerDescription').value = partner.description || '';
    document.getElementById('partnerImage').value = partner.image || '';
    document.getElementById('partnerLink').value = partner.link || '';
    document.getElementById('partnerStatus').value = partner.is_active ? 'true' : 'false';

    openModal(true);
}

async function togglePartnerStatus(id, currentStatus) {
    if ( !confirm(`Are you sure you want to ${currentStatus ? 'deactivate' : 'activate'} this partner?`) ) {
        return;
    }

    try {
        const response = await fetch(`/api/put/about_us/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content
            },
            body: JSON.stringify({ is_active: !currentStatus })
        });

        if ( response.ok ) {
            showAlert(`Partner ${currentStatus ? 'deactivated' : 'activated'} successfully!`, 'success');
            loadPartnersData();
        } else {
            const error = await response.json();
            showAlert('Failed to update partner: ' + (
                error.error || 'Unknown error'
            ), 'error');
        }
    } catch ( error ) {
        console.error('Error toggling partner:', error);
        showAlert('Error updating partner: ' + error.message, 'error');
    }
}

async function deletePartner(id) {
    if ( !confirm('Are you sure you want to delete this partner? This action cannot be undone.') ) {
        return;
    }

    try {
        const response = await fetch(`/api/delete/about_us/${id}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( response.ok ) {
            showAlert('Partner deleted successfully!', 'success');
            loadPartnersData();
        } else {
            const error = await response.json();
            showAlert('Failed to delete partner: ' + (
                error.error || 'Unknown error'
            ), 'error');
        }
    } catch ( error ) {
        console.error('Error deleting partner:', error);
        showAlert('Error deleting partner: ' + error.message, 'error');
    }
}

partnerForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    const formData = new FormData(this);
    const data = Object.fromEntries(formData);

    if ( data.years_experience ) data.years_experience = parseInt(data.years_experience);
    if ( data.display_order ) data.display_order = parseInt(data.display_order);
    data.is_active = data.is_active === 'true';

    const submitBtn = this.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

    try {
        let response;
        if ( currentPartnerId ) {
            response = await fetch(`/api/put/about_us/${currentPartnerId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content
                },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch('/api/post/about_us', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content
                },
                body: JSON.stringify(data)
            });
        }

        if ( response.ok ) {
            showAlert(`Partner ${currentPartnerId ? 'updated' : 'created'} successfully!`, 'success');
            closeModal();
            loadPartnersData();
        } else {
            const error = await response.json();
            showAlert('Failed to save partner: ' + (
                error.error || 'Unknown error'
            ), 'error');
        }
    } catch ( error ) {
        console.error('Error saving partner:', error);
        showAlert('Error saving partner: ' + error.message, 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Save Partner';
    }
});

document.addEventListener('DOMContentLoaded', function () {
    loadPartnersData();

    document.getElementById('addPartnerBtn').addEventListener('click', () => openModal(false));
    document.getElementById('refreshBtn').addEventListener('click', loadPartnersData);

    if ( closeBtn ) closeBtn.addEventListener('click', closeModal);
    if ( cancelBtn ) cancelBtn.addEventListener('click', closeModal);

    window.addEventListener('click', function (event) {
        if ( event.target === modal ) {
            closeModal();
        }
    });
});