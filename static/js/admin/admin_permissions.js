let currentPage = 1;
const perPage = 20;
let currentUserId = null;

const PERMISSION_GROUPS = [
    {
        name: 'Bookings',
        permissions: [
            { key: 'bookings_view', label: 'View Bookings' },
            { key: 'bookings_edit', label: 'Edit Bookings' },
            { key: 'bookings_delete', label: 'Delete Bookings' }
        ]
    },
    {
        name: 'Users',
        permissions: [
            { key: 'users_view', label: 'View Users' },
            { key: 'users_edit', label: 'Edit Users' },
            { key: 'users_delete', label: 'Delete Users' },
            { key: 'users_reset_password', label: 'Reset Passwords' }
        ]
    },
    {
        name: 'Schedule',
        permissions: [
            { key: 'schedule_view', label: 'View Schedule' },
            { key: 'schedule_create', label: 'Create Flights' },
            { key: 'schedule_edit', label: 'Edit Flights' },
            { key: 'schedule_delete', label: 'Delete Flights' }
        ]
    },
    {
        name: 'Configurations',
        permissions: [
            { key: 'config_view', label: 'View Configs' },
            { key: 'config_edit', label: 'Edit Configs' },
            { key: 'config_delete', label: 'Delete Configs' }
        ]
    },
    {
        name: 'Meals',
        permissions: [
            { key: 'meals_view', label: 'View Meals' },
            { key: 'meals_edit', label: 'Edit Meals' },
            { key: 'meals_delete', label: 'Delete Meals' }
        ]
    },
    {
        name: 'About Us',
        permissions: [
            { key: 'about_us_view', label: 'View About Us' },
            { key: 'about_us_edit', label: 'Edit About Us' },
            { key: 'about_us_delete', label: 'Delete About Us' }
        ]
    },
    {
        name: 'Transactions',
        permissions: [
            { key: 'transactions_view', label: 'View Transactions' },
            { key: 'transactions_create', label: 'Create Transactions' }
        ]
    },
    {
        name: 'Web Configs',
        permissions: [
            { key: 'web_configs_view', label: 'View Pages' },
            { key: 'web_configs_create', label: 'Create Pages' },
            { key: 'web_configs_edit', label: 'Edit Pages' },
            { key: 'web_configs_delete', label: 'Delete Pages' }
        ]
    },
    {
        name: 'Weather',
        permissions: [
            { key: 'weather_view', label: 'View Weather' },
            { key: 'weather_clear_cache', label: 'Clear Weather Cache' }
        ]
    },
    {
        name: 'Payments',
        permissions: [
            { key: 'payment_mass', label: 'Mass Payments' }
        ]
    }
];

// ===== RENDER PERMISSION CHECKBOXES =====
function renderPermissionCheckboxes() {
    const container = document.getElementById('permissionsContainer');
    if ( !container ) return;

    let html = '';
    PERMISSION_GROUPS.forEach(group => {
        html += `
            <div class="permission-group card" style="background: var(--bg-input); padding: 1rem;">
                <h4 class="text-sm fw-600 mb-1" style="border-bottom: 1px solid var(--border); padding-bottom: 0.3rem;">${group.name}</h4>
        `;
        group.permissions.forEach(perm => {
            html += `
                <div class="permission-item flex gap-1" style="padding: 0.3rem 0;">
                    <label class="checkbox" style="flex: 1;">
                        <input type="checkbox" name="permissions" value="${perm.key}" id="perm_${perm.key}">
                        <span class="text-sm">${perm.label}</span>
                    </label>
                    <input type="number" class="permission-value form-control" data-perm="${perm.key}" value="1" min="0" max="65535" step="1" style="width: 70px; padding: 0.2rem 0.4rem; font-size: 0.8rem; text-align: center;">
                </div>
            `;
        });
        html += `</div>`;
    });

    container.innerHTML = html;

    document.querySelectorAll('#permissionsContainer input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', function () {
            const valueInput = this.closest('.permission-item').querySelector('.permission-value');
            if ( valueInput ) {
                valueInput.disabled = !this.checked;
                if ( !this.checked ) {
                    valueInput.value = 0;
                } else {
                    valueInput.value = 1;
                }
            }
        });
    });
}

// ===== LOAD USERS =====
async function loadUsers(page = 1, search = '') {
    currentPage = page;
    const container = document.getElementById('usersTableBody');
    container.innerHTML = '<tr><td colspan="5" class="loading-cell text-center"><i class="fas fa-spinner fa-spin"></i> Loading users...</td></tr>';

    try {
        const params = new URLSearchParams({
                                               page: page,
                                               per_page: perPage
                                           });
        if ( search ) params.append('search', search);

        const response = await fetch(`/admin/api/users?${params}`);
        if ( !response.ok ) throw new Error('Failed to load users');

        const data = await response.json();
        displayUsers(data);

    } catch ( error ) {
        console.error('Error loading users:', error);
        container.innerHTML = '<tr><td colspan="5" class="loading-cell text-center">Error loading users</td></tr>';
    }
}

function displayUsers(data) {
    const container = document.getElementById('usersTableBody');
    const pagination = document.getElementById('pagination');

    if ( data.users.length === 0 ) {
        container.innerHTML = '<tr><td colspan="5" class="loading-cell text-center">No users found</td></tr>';
        pagination.innerHTML = '';
        return;
    }

    container.innerHTML = data.users.map(user => {
        let permCount = 0;
        try {
            if ( user.metadata ) {
                const metadata = typeof user.metadata === 'string' ? JSON.parse(user.metadata) : user.metadata;
                const perms = metadata.permissions || {};
                permCount = Object.keys(perms).filter(k => perms[k] > 0).length;
            }
        } catch ( e ) {}

        return `
        <tr>
            <td>${user.id}</td>
            <td><strong>${user.nickname}</strong></td>
            <td><span class="badge badge-${user.user_group.toLowerCase()}">${user.user_group}</span></td>
            <td><span class="badge badge-info">${permCount} permissions</span></td>
            <td>
                <button onclick="editPermissions(${user.id}, '${user.nickname}')" class="btn btn-primary btn-small">
                    <i class="fas fa-edit"></i> Edit
                </button>
            </td>
        </tr>
    `;
    }).join('');

    pagination.innerHTML = `
        <button onclick="loadUsers(${currentPage - 1}, document.getElementById('userSearch').value)" ${currentPage <= 1 ? 'disabled' : ''}>
            <i class="fas fa-chevron-left"></i> Previous
        </button>
        <span class="pagination-info">Page ${currentPage} of ${data.total_pages}</span>
        <button onclick="loadUsers(${currentPage + 1}, document.getElementById('userSearch').value)" ${currentPage >= data.total_pages ? 'disabled' : ''}>
            Next <i class="fas fa-chevron-right"></i>
        </button>
    `;
}

// ===== SEARCH =====
function searchUsers() {
    const search = document.getElementById('userSearch').value.trim();
    loadUsers(1, search);
}

function clearSearch() {
    document.getElementById('userSearch').value = '';
    loadUsers(1);
}

// ===== EDIT PERMISSIONS =====
async function editPermissions(userId, nickname) {
    currentUserId = userId;
    document.getElementById('modalUserName').textContent = nickname;
    document.getElementById('editUserId').value = userId;

    try {
        const response = await fetch(`/admin/api/users/${userId}`);
        if ( !response.ok ) throw new Error('Failed to load user');

        const user = await response.json();

        let perms = {};
        try {
            if ( user.metadata ) {
                const metadata = typeof user.metadata === 'string' ? JSON.parse(user.metadata) : user.metadata;
                perms = metadata.permissions || {};
            }
        } catch ( e ) {
            console.error('Error parsing metadata:', e);
        }

        document.querySelectorAll('#permissionForm input[type="checkbox"]').forEach(cb => {
            cb.checked = false;
            const valueInput = cb.closest('.permission-item').querySelector('.permission-value');
            if ( valueInput ) {
                valueInput.disabled = true;
                valueInput.value = 0;
            }
        });

        Object.keys(perms).forEach(key => {
            const value = perms[key];
            if ( value > 0 ) {
                const cb = document.getElementById(`perm_${key}`);
                if ( cb ) {
                    cb.checked = true;
                    const valueInput = cb.closest('.permission-item').querySelector('.permission-value');
                    if ( valueInput ) {
                        valueInput.disabled = false;
                        valueInput.value = value;
                    }
                }
            }
        });

        document.getElementById('permissionModal').classList.add('active');

    } catch ( error ) {
        console.error('Error loading user permissions:', error);
        showAlert('Error loading user permissions', 'error');
    }
}

// ===== SAVE PERMISSIONS =====
document.getElementById('permissionForm').addEventListener('submit', async function (e) {
    e.preventDefault();

    const userId = document.getElementById('editUserId').value;
    const permissions = {};

    document.querySelectorAll('#permissionForm input[type="checkbox"]:checked').forEach(cb => {
        const valueInput = cb.closest('.permission-item').querySelector('.permission-value');
        if ( valueInput ) {
            const val = parseInt(valueInput.value);
            if ( !isNaN(val) && val > 0 ) {
                permissions[cb.value] = val;
            } else {
                permissions[cb.value] = 1;
            }
        }
    });

    const metadata = { permissions: permissions };

    try {
        const response = await fetch(`/admin/api/users/${userId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify({
                                     metadata: JSON.stringify(metadata)
                                 })
        });

        if ( response.ok ) {
            showAlert('Permissions updated successfully!', 'success');
            closeModal();
            loadUsers(currentPage, document.getElementById('userSearch').value);
        } else {
            const error = await response.json();
            showAlert('Failed to update permissions: ' + (
                error.error || 'Unknown error'
            ), 'error');
        }
    } catch ( error ) {
        console.error('Error saving permissions:', error);
        showAlert('Error saving permissions', 'error');
    }
});

// ===== SELECT / DESELECT ALL =====
function selectAll() {
    document.querySelectorAll('#permissionForm input[type="checkbox"]').forEach(cb => {
        cb.checked = true;
        const valueInput = cb.closest('.permission-item').querySelector('.permission-value');
        if ( valueInput ) {
            valueInput.disabled = false;
            if ( valueInput.value === '0' || valueInput.value === '' ) {
                valueInput.value = 1;
            }
        }
    });
}

function deselectAll() {
    document.querySelectorAll('#permissionForm input[type="checkbox"]').forEach(cb => {
        cb.checked = false;
        const valueInput = cb.closest('.permission-item').querySelector('.permission-value');
        if ( valueInput ) {
            valueInput.disabled = true;
            valueInput.value = 0;
        }
    });
}

// ===== MODAL =====
function closeModal() {
    document.getElementById('permissionModal').classList.remove('active');
    currentUserId = null;
}

// ===== ALERTS =====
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

// ===== ENTER KEY =====
document.getElementById('userSearch').addEventListener('keypress', function (e) {
    if ( e.key === 'Enter' ) {
        searchUsers();
    }
});

// ===== INIT =====
document.addEventListener('DOMContentLoaded', function () {
    renderPermissionCheckboxes();
    loadUsers();
});