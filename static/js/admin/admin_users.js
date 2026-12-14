let currentPage = 1;
const perPage = 20;
let currentUserId = null;

// ===== STATS =====
async function loadStats() {
    try {
        const response = await fetch('/admin/api/users/stats');
        if ( !response.ok ) {
            throw new Error('Failed to load statistics');
        }

        const stats = await response.json();
        displayStats(stats);

    } catch ( error ) {
        console.error('Error loading stats:', error);
        document.getElementById('statsGrid').innerHTML = '<div class="alert alert-error">Error loading statistics</div>';
    }
}

function displayStats(stats) {
    const statsGrid = document.getElementById('statsGrid');

    statsGrid.innerHTML = `
        <div class="stat-card card text-center">
            <div class="stat-value text-2xl fw-700 text-accent">${stats.total_users || 0}</div>
            <div class="stat-label text-muted text-sm">Total Users</div>
        </div>
        <div class="stat-card card text-center">
            <div class="stat-value text-2xl fw-700 text-accent">${stats.total_miles || 0}</div>
            <div class="stat-label text-muted text-sm">Total Miles</div>
        </div>
    `;
}

// ===== USERS =====
async function loadUsers(page = 1) {
    currentPage = page;
    const container = document.getElementById('usersTableBody');
    container.innerHTML = '<tr><td colspan="6" class="loading-cell text-center"><i class="fas fa-spinner fa-spin"></i> Loading users...</td></tr>';

    const search = document.getElementById('searchFilter').value;
    const group = document.getElementById('groupFilter').value;
    const status = document.getElementById('statusFilter').value;

    try {
        const params = new URLSearchParams({
                                               page: page,
                                               per_page: perPage,
                                               ...(
                                                   search && { search: search }
                                               ),
                                               ...(
                                                   group && { group: group }
                                               ),
                                               ...(
                                                   status && { status: status }
                                               )
                                           });

        const response = await fetch(`/admin/api/users?${params}`);
        if ( !response.ok ) {
            throw new Error('Failed to load users');
        }

        const data = await response.json();
        displayUsers(data);

    } catch ( error ) {
        console.error('Error loading users:', error);
        container.innerHTML = `<tr><td colspan="6" class="loading-cell text-center">Error loading users: ${error.message}</td></tr>`;
    }
}

function displayUsers(data) {
    const container = document.getElementById('usersTableBody');
    const pagination = document.getElementById('pagination');

    if ( data.users.length === 0 ) {
        container.innerHTML = '<tr><td colspan="6" class="loading-cell text-center">No users found</td></tr>';
        pagination.innerHTML = '';
        return;
    }

    container.innerHTML = data.users.map(user => {
        const statusText = user.status || 'active';
        const statusClass = statusText === 'active' ? 'text-success' : 'text-danger';

        return `
        <tr>
            <td>${user.id}</td>
            <td><strong>${user.nickname}</strong></td>
            <td><span class="badge badge-${user.user_group.toLowerCase()}">${user.user_group}</span></td>
            <td>${user.miles || 0}</td>
            <td><span class="${statusClass}">${statusText}</span></td>
            <td>
                <button onclick="openUserModal(${user.id})" class="btn btn-primary btn-small">
                    <i class="fas fa-edit"></i> Edit
                </button>
            </td>
        </tr>
    `;
    }).join('');

    pagination.innerHTML = `
        <button onclick="loadUsers(${currentPage - 1})" ${currentPage <= 1 ? 'disabled' : ''}>
            <i class="fas fa-chevron-left"></i> Previous
        </button>
        <span class="pagination-info">Page ${currentPage} of ${data.total_pages}</span>
        <button onclick="loadUsers(${currentPage + 1})" ${currentPage >= data.total_pages ? 'disabled' : ''}>
            Next <i class="fas fa-chevron-right"></i>
        </button>
    `;
}

function clearFilters() {
    document.getElementById('searchFilter').value = '';
    document.getElementById('groupFilter').value = '';
    document.getElementById('statusFilter').value = '';
    loadUsers(1);
}

// ===== USER MODAL =====
function openUserModal(userId) {
    currentUserId = userId;
    const modal = document.getElementById('userModal');
    const modalBody = document.getElementById('modalBody');

    modalBody.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Loading user details...</div>';
    modal.classList.add('active');

    fetchUserDetails(userId);
}

async function fetchUserDetails(userId) {
    try {
        const response = await fetch(`/admin/api/users/${userId}`);
        if ( !response.ok ) {
            throw new Error('Failed to load user details');
        }

        const user = await response.json();
        displayUserModal(user);

    } catch ( error ) {
        console.error('Error loading user details:', error);
        document.getElementById('modalBody').innerHTML = `<div class="alert alert-error">Error loading user details: ${error.message}</div>`;
    }
}

function displayUserModal(user) {
    const modalBody = document.getElementById('modalBody');

    modalBody.innerHTML = `
        <form id="userForm">
            <div class="form-group">
                <label class="text-sm fw-500">User ID</label>
                <input type="text" class="form-control" value="${user.id}" readonly>
            </div>

            <div class="form-group">
                <label for="nickname" class="required text-sm fw-500">Nickname</label>
                <input type="text" id="nickname" class="form-control" name="nickname" value="${user.nickname}" required>
            </div>

            <div class="form-group">
                <label for="virtualId" class="text-sm fw-500">Virtual ID (Roblox)</label>
                <input type="number" id="virtualId" class="form-control" name="virtual_id" value="${user.virtual_id || ''}">
            </div>

            <div class="form-group">
                <label for="socialId" class="text-sm fw-500">Social ID (Discord)</label>
                <input type="number" id="socialId" class="form-control" name="social_id" value="${user.social_id || ''}">
            </div>

            <div class="form-group">
                <label for="miles" class="required text-sm fw-500">Miles</label>
                <input type="number" id="miles" class="form-control" name="miles" value="${user.miles || 0}" required>
            </div>

            <div class="form-group">
                <label for="userGroup" class="required text-sm fw-500">User Group</label>
                <select id="userGroup" class="form-control" name="user_group" required>
                    <option value="PAX" ${user.user_group === 'PAX' ? 'selected' : ''}>Passenger</option>
                    <option value="STF" ${user.user_group === 'STF' ? 'selected' : ''}>Staff</option>
                    <option value="HQ" ${user.user_group === 'HQ' ? 'selected' : ''}>HQ</option>
                </select>
            </div>

            <div class="form-group">
                <label for="subgroup" class="required text-sm fw-500">Subgroup</label>
                <input type="text" id="subgroup" class="form-control" name="subgroup" value="${user.subgroup || ''}" required>
            </div>

            <div class="form-group">
                <label for="link" class="text-sm fw-500">Link</label>
                <input type="text" id="link" class="form-control" name="link" value="${user.link || ''}">
            </div>

            <div class="form-group">
                <label for="status" class="text-sm fw-500">Status</label>
                <select id="status" class="form-control" name="status">
                    <option value="active" ${(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        user.status || 'active'
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    ) === 'active' ? 'selected' : ''}>Active</option>
                    <option value="inactive" ${user.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                </select>
            </div>

            <div class="form-group">
                <label class="text-sm fw-500">Created</label>
                <input type="text" class="form-control" value="${new Date(user.created_at * 1000).toLocaleString()}" readonly>
            </div>

            <div class="user-actions flex gap-1 flex-wrap" style="border-top: 1px solid var(--border); padding-top: 1rem; margin-top: 1rem;">
                <button type="button" class="btn btn-info" onclick="showResetPasswordModal(${user.id})">
                    <i class="fas fa-key"></i> Reset Password
                </button>
                <button type="button" class="btn btn-danger" onclick="deleteUser(${user.id})">
                    <i class="fas fa-trash"></i> Delete User
                </button>
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">Save Changes</button>
            </div>
        </form>
    `;

    document.getElementById('userForm').addEventListener('submit', saveUserChanges);
}

async function saveUserChanges(event) {
    event.preventDefault();

    const formData = new FormData(event.target);
    const data = {
        nickname: formData.get('nickname'),
        virtual_id: formData.get('virtual_id') ? parseInt(formData.get('virtual_id')) : null,
        social_id: formData.get('social_id') ? parseInt(formData.get('social_id')) : null,
        miles: parseInt(formData.get('miles')) || 0,
        user_group: formData.get('user_group'),
        subgroup: formData.get('subgroup'),
        link: formData.get('link') || '',
        status: formData.get('status'),
        pending: formData.get('pending') || ''
    };

    if ( !data.nickname || data.nickname.length < 3 || data.nickname.length > 50 ) {
        showAlert('Nickname must be between 3 and 50 characters', 'error');
        return;
    }

    if ( isNaN(data.miles) || data.miles < -2147483648 || data.miles > 2147483647 ) {
        showAlert('Invalid miles value', 'error');
        return;
    }

    try {
        const response = await fetch(`/admin/api/users/${currentUserId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify(data)
        });

        if ( !response.ok ) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to update user');
        }

        closeModal();
        loadUsers(currentPage);
        loadStats();
        showAlert('User updated successfully!', 'success');

    } catch ( error ) {
        console.error('Error updating user:', error);
        showAlert('Error updating user: ' + error.message, 'error');
    }
}

// ===== RESET PASSWORD =====
function showResetPasswordModal(userId) {
    document.getElementById('resetUserId').value = userId;
    document.getElementById('resetPasswordModal').classList.add('active');
    document.getElementById('resetPasswordMessage').style.display = 'none';
    document.getElementById('resetPasswordForm').reset();
}

function closeResetPasswordModal() {
    document.getElementById('resetPasswordModal').classList.remove('active');
    document.getElementById('resetPasswordForm').reset();
    document.getElementById('resetPasswordMessage').style.display = 'none';
}

document.getElementById('resetPasswordForm').addEventListener('submit', async function (event) {
    event.preventDefault();

    const userId = document.getElementById('resetUserId').value;
    const newPassword = document.getElementById('resetNewPassword').value;
    const confirmPassword = document.getElementById('resetConfirmPassword').value;
    const messageDiv = document.getElementById('resetPasswordMessage');

    if ( !newPassword || !confirmPassword ) {
        showResetPasswordMessage('Please fill in all fields', 'error');
        return;
    }

    if ( newPassword.length < 6 ) {
        showResetPasswordMessage('New password must be at least 6 characters', 'error');
        return;
    }

    if ( newPassword !== confirmPassword ) {
        showResetPasswordMessage('New passwords do not match', 'error');
        return;
    }

    try {
        const response = await fetch(`/admin/api/users/${userId}/reset-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify({
                                     new_password: newPassword
                                 })
        });

        const result = await response.json();

        if ( response.ok ) {
            showResetPasswordMessage(result.message, 'success');
            setTimeout(() => {
                closeResetPasswordModal();
                closeModal();
            }, 1500);
        } else {
            showResetPasswordMessage(result.error || 'Failed to reset password', 'error');
        }
    } catch ( error ) {
        console.error('Password reset error:', error);
        showResetPasswordMessage('Error resetting password', 'error');
    }
});

function showResetPasswordMessage(message, type) {
    const messageDiv = document.getElementById('resetPasswordMessage');
    messageDiv.textContent = message;
    messageDiv.className = type === 'success' ? 'alert alert-success' : 'alert alert-error';
    messageDiv.style.display = 'block';
}

// ===== DELETE USER =====
async function deleteUser(userId) {
    if ( !confirm('Are you sure you want to delete this user? This action cannot be undone.') ) {
        return;
    }

    try {
        const response = await fetch(`/admin/api/users/${userId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( !response.ok ) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to delete user');
        }

        closeModal();
        loadUsers(currentPage);
        loadStats();
        showAlert('User deleted successfully!', 'success');

    } catch ( error ) {
        console.error('Error deleting user:', error);
        showAlert('Error deleting user: ' + error.message, 'error');
    }
}

// ===== CREATE USER =====
function showCreateUserModal() {
    document.getElementById('createUserModal').classList.add('active');
    document.getElementById('createUserForm').reset();
}

function closeCreateUserModal() {
    document.getElementById('createUserModal').classList.remove('active');
    document.getElementById('createUserForm').reset();
}

document.getElementById('createUserForm').addEventListener('submit', async function (event) {
    event.preventDefault();

    const formData = new FormData(event.target);
    const data = {
        nickname: formData.get('nickname'),
        password: formData.get('password'),
        user_group: formData.get('user_group'),
        subgroup: formData.get('subgroup'),
        virtual_id: formData.get('virtual_id') ? parseInt(formData.get('virtual_id')) : null,
        social_id: formData.get('social_id') ? parseInt(formData.get('social_id')) : null,
        status: formData.get('status') || 'active'
    };

    if ( !data.nickname || data.nickname.length < 3 ) {
        alert('Nickname must be at least 3 characters');
        return;
    }

    if ( !data.password || data.password.length < 6 ) {
        alert('Password must be at least 6 characters');
        return;
    }

    try {
        const response = await fetch('/api/post/user', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify(data)
        });

        if ( !response.ok ) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to create user');
        }

        closeCreateUserModal();
        loadUsers(1);
        loadStats();
        showAlert('User created successfully!', 'success');

    } catch ( error ) {
        console.error('Error creating user:', error);
        showAlert('Error creating user: ' + error.message, 'error');
    }
});

// ===== MODALS =====
function closeModal() {
    document.getElementById('userModal').classList.remove('active');
    currentUserId = null;
}

document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', function () {
        const modal = this.closest('.modal');
        if ( modal ) {
            modal.classList.remove('active');
        }
    });
});

document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', function (e) {
        if ( e.target === this ) {
            this.classList.remove('active');
        }
    });
});

// ===== ALERTS =====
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

// ===== ENTER KEY =====
document.getElementById('searchFilter').addEventListener('keypress', function (e) {
    if ( e.key === 'Enter' ) {
        loadUsers(1);
    }
});

// ===== INIT =====
document.addEventListener('DOMContentLoaded', function () {
    loadStats();
    loadUsers();
});