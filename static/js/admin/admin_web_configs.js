let currentPages = [];
let pageToDelete = null;

async function loadPages(state = '-1') {
    try {
        const container = document.getElementById('pagesList');
        container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><p>Loading pages...</p></div>';

        const response = await fetch(`/api/get/web_config/state/${state}`);
        if ( !response.ok ) throw new Error('Failed to load pages');

        currentPages = await response.json();
        renderPages();
    } catch ( error ) {
        console.error('Error loading pages:', error);
        showAlert('Error loading pages: ' + error.message, 'error');
    }
}

function renderPages() {
    const container = document.getElementById('pagesList');

    if ( !currentPages || currentPages.length === 0 ) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-folder-open"></i>
                <h3>No Pages Found</h3>
                <p>Create your first page to get started!</p>
            </div>
        `;
        return;
    }

    container.innerHTML = currentPages.map(page => `
        <div class="page-item card flex-between flex-wrap gap-1" style="padding: 1rem 1.2rem;">
            <div class="page-info" style="flex: 1;">
                <div class="page-name text fw-500">${page.page_display}</div>
                <div class="page-details flex gap-1 flex-wrap" style="margin-top: 0.2rem;">
                    <span class="page-state badge ${page.state === 1 ? 'badge-success' : 'badge-danger'}">
                        <i class="fas ${page.state === 1 ? 'fa-eye' : 'fa-eye-slash'}"></i>
                        ${page.state === 1 ? 'Visible' : 'Hidden'}
                    </span>
                    <span class="page-url text-muted text-sm" style="font-family: monospace; background: var(--bg-input); padding: 0.1rem 0.5rem; border-radius: var(--radius-sm);">/${page.page_name}</span>
                </div>
            </div>
            <div class="page-actions flex gap-1 flex-wrap">
                <button class="btn btn-secondary btn-small" onclick="togglePageState(${page.id}, ${page.state})"
                        title="${page.state === 1 ? 'Hide from navigation' : 'Show in navigation'}">
                    <i class="fas ${page.state === 1 ? 'fa-eye-slash' : 'fa-eye'}"></i>
                    ${page.state === 1 ? 'Hide' : 'Show'}
                </button>
                <button class="btn btn-info btn-small" onclick="editPage(${page.id})" title="Edit">
                    <i class="fas fa-edit"></i> Edit
                </button>
                <button class="btn btn-danger btn-small" onclick="confirmDelete(${page.id}, '${page.page_display}')" title="Delete">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        </div>
    `).join('');
}

async function togglePageState(pageId, currentState) {
    const newState = currentState === 1 ? 0 : 1;
    const action = newState === 1 ? 'shown' : 'hidden';

    try {
        const response = await fetch(`/api/put/web_config/${pageId}/${newState}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( response.ok ) {
            showAlert(`Page ${action} in navigation successfully`, 'success');
            loadPages(document.getElementById('stateFilter').value);
        } else {
            throw new Error('Failed to update page state');
        }
    } catch ( error ) {
        console.error('Error toggling page:', error);
        showAlert('Error updating page: ' + error.message, 'error');
    }
}

function createPage() {
    document.getElementById('modalTitle').textContent = 'Add New Page';
    document.getElementById('pageForm').reset();
    document.getElementById('pageId').value = '';
    document.getElementById('pageState').value = '1';
    document.getElementById('pageModal').classList.add('active');
}

async function editPage(pageId) {
    try {
        const response = await fetch(`/api/get/web_config/id/${pageId}`);
        if ( !response.ok ) throw new Error('Failed to load page');

        const page = await response.json();

        document.getElementById('modalTitle').textContent = 'Edit Page';
        document.getElementById('pageId').value = page.id;
        document.getElementById('pageName').value = page.page_name;
        document.getElementById('pageDisplay').value = page.page_display;
        document.getElementById('pageState').value = page.state.toString();

        document.getElementById('pageModal').classList.add('active');
    } catch ( error ) {
        console.error('Error loading page:', error);
        showAlert('Error loading page: ' + error.message, 'error');
    }
}

async function savePage(formData) {
    const pageId = document.getElementById('pageId').value;
    const isEdit = !!pageId;

    const submitBtn = document.getElementById('submitBtn');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

    try {
        const url = isEdit
            ? `/api/put/page_content/${formData.page_name}`
            : '/api/post/web_config/';

        const method = isEdit ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify(formData)
        });

        if ( response.ok ) {
            showAlert(`Page ${isEdit ? 'updated' : 'created'} successfully`, 'success');
            document.getElementById('pageModal').classList.remove('active');
            loadPages(document.getElementById('stateFilter').value);
        } else {
            const error = await response.json();
            throw new Error(error.error || 'Failed to save page');
        }
    } catch ( error ) {
        console.error('Error saving page:', error);
        showAlert('Error saving page: ' + error.message, 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fas fa-save"></i> Save Page';
    }
}

function confirmDelete(pageId, pageName) {
    pageToDelete = pageId;
    document.getElementById('deletePageName').textContent = pageName;
    document.getElementById('deleteModal').classList.add('active');
}

async function deletePage() {
    if ( !pageToDelete ) return;

    const deleteBtn = document.getElementById('confirmDeleteBtn');
    deleteBtn.disabled = true;
    deleteBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Deleting...';

    try {
        const response = await fetch(`/api/delete/web_config/${pageToDelete}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( response.ok ) {
            showAlert('Page deleted successfully', 'success');
            document.getElementById('deleteModal').classList.remove('active');
            loadPages(document.getElementById('stateFilter').value);
        } else {
            throw new Error('Failed to delete page');
        }
    } catch ( error ) {
        console.error('Error deleting page:', error);
        showAlert('Error deleting page: ' + error.message, 'error');
    } finally {
        pageToDelete = null;
        deleteBtn.disabled = false;
        deleteBtn.innerHTML = '<i class="fas fa-trash"></i> Delete Page';
    }
}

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
    }, 4000);
}

document.addEventListener('DOMContentLoaded', function () {
    loadPages();
    document.getElementById('stateFilter').addEventListener('change', function () {
        loadPages(this.value);
    });
    document.getElementById('createPageBtn').addEventListener('click', createPage);
    document.getElementById('pageForm').addEventListener('submit', function (e) {
        e.preventDefault();
        const formData = {
            page_name: document.getElementById('pageName').value.trim(),
            page_display: document.getElementById('pageDisplay').value.trim(),
            state: parseInt(document.getElementById('pageState').value)
        };

        if ( !formData.page_name ) {
            showAlert('Please enter a page URL', 'error');
            return;
        }

        if ( !formData.page_display ) {
            showAlert('Please enter a display name', 'error');
            return;
        }

        savePage(formData);
    });

    document.querySelectorAll('.modal-close').forEach(closeBtn => {
        closeBtn.addEventListener('click', function () {
            const modal = this.closest('.modal');
            if ( modal ) modal.classList.remove('active');
        });
    });

    document.getElementById('cancelBtn').addEventListener('click', function () {
        document.getElementById('pageModal').classList.remove('active');
    });

    document.getElementById('cancelDeleteBtn').addEventListener('click', function () {
        document.getElementById('deleteModal').classList.remove('active');
    });

    document.getElementById('confirmDeleteBtn').addEventListener('click', deletePage);

    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', function (e) {
            if ( e.target === this ) {
                this.classList.remove('active');
            }
        });
    });
});