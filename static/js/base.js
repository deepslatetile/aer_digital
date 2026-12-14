// ============================================
// BASE.JS — Навигация, авторизация, тема
// ============================================

// ===== НАВИГАЦИЯ =====
async function loadNavigation() {
    try {
        const response = await fetch('/api/get/web_config/state/1');
        const pages = await response.json();

        const navMenu = document.getElementById('navMenu');
        const mobileDropdownMenu = document.getElementById('mobileDropdownMenu');

        navMenu.innerHTML = '';
        mobileDropdownMenu.innerHTML = '';

        pages.forEach(page => {
            const desktopItem = document.createElement('li');
            desktopItem.className = 'nav-item';
            const desktopLink = document.createElement('a');
            desktopLink.href = `/${page.page_name}`;
            desktopLink.textContent = page.page_display;
            desktopItem.appendChild(desktopLink);
            navMenu.appendChild(desktopItem);

            const mobileItem = document.createElement('li');
            mobileItem.className = 'mobile-dropdown-item';
            const mobileLink = document.createElement('a');
            mobileLink.href = `/${page.page_name}`;
            mobileLink.textContent = page.page_display;
            mobileItem.appendChild(mobileLink);
            mobileDropdownMenu.appendChild(mobileItem);
        });

        await addAdminButton();

    } catch ( error ) {
        console.error('Error loading navigation:', error);
        const fallbackPages = [
            { page_name: '', page_display: 'Home' },
            { page_name: 'schedule', page_display: 'Schedule' }
        ];

        const navMenu = document.getElementById('navMenu');
        const mobileDropdownMenu = document.getElementById('mobileDropdownMenu');

        navMenu.innerHTML = '';
        mobileDropdownMenu.innerHTML = '';

        fallbackPages.forEach(page => {
            const desktopItem = document.createElement('li');
            desktopItem.className = 'nav-item';
            const desktopLink = document.createElement('a');
            desktopLink.href = `/${page.page_name}`;
            desktopLink.textContent = page.page_display;
            desktopItem.appendChild(desktopLink);
            navMenu.appendChild(desktopItem);

            const mobileItem = document.createElement('li');
            mobileItem.className = 'mobile-dropdown-item';
            const mobileLink = document.createElement('a');
            mobileLink.href = `/${page.page_name}`;
            mobileLink.textContent = page.page_display;
            mobileItem.appendChild(mobileLink);
            mobileDropdownMenu.appendChild(mobileItem);
        });

        await addAdminButton();
    }
}

// ===== ПРОВЕРКА АДМИНА =====
let isAdmin = false;

async function checkIsAdmin() {
    try {
        const response = await fetch('/api/auth/me');
        if ( !response.ok ) return false;

        const user = await response.json();

        const adminPermissions = [
            "bookings_view", "bookings_edit", "bookings_delete",
            "payment_mass", "users_view", "users_edit", "user_delete",
            "users_reset_password", "weather_view", "weather_clear_cache",
            "about_us_edit", "about_us_delete", "config_edit", "config_delete",
            "meals_edit", "meals_delete", "schedule_edit", "schedule_create",
            "schedule_delete", "transactions_view", "transactions_create",
            "web_configs_edit", "web_configs_create", "web_configs_delete"
        ];

        if ( user.metadata ) {
            let metadata = user.metadata;
            if ( typeof metadata === 'string' ) {
                try {
                    metadata = JSON.parse(metadata);
                } catch ( e ) {
                    console.error('Failed to parse metadata:', e);
                }
            }
            const permissions = metadata.permissions || {};
            return adminPermissions.some(perm => permissions[perm] !== undefined);
        }
        return false;

    } catch ( error ) {
        console.error('Error checking admin status:', error);
        return false;
    }
}

async function addAdminButton() {
    try {
        const response = await fetch('/api/auth/me');
        if ( response.ok ) {
            const user = await response.json();

            const adminPermissions = [
                "bookings_view", "bookings_edit", "bookings_delete",
                "payment_mass", "users_view", "users_edit", "user_delete",
                "users_reset_password", "weather_view", "weather_clear_cache",
                "about_us_edit", "about_us_delete", "config_edit", "config_delete",
                "meals_edit", "meals_delete", "schedule_edit", "schedule_create",
                "schedule_delete", "transactions_view", "transactions_create",
                "web_configs_edit", "web_configs_create", "web_configs_delete"
            ];

            let hasAdminPermission = false;

            if ( user.metadata ) {
                let metadata = user.metadata;
                if ( typeof metadata === 'string' ) {
                    try {
                        metadata = JSON.parse(metadata);
                    } catch ( e ) {
                        console.error('Failed to parse metadata:', e);
                    }
                }
                const permissions = metadata.permissions || {};
                hasAdminPermission = adminPermissions.some(perm => permissions[perm] !== undefined);
            }

            if ( hasAdminPermission ) {
                isAdmin = true;

                const navMenu = document.getElementById('navMenu');
                const adminItem = document.createElement('li');
                adminItem.className = 'nav-item';
                const adminLink = document.createElement('a');
                adminLink.href = '/admin';
                adminLink.textContent = 'Admin Panel';
                adminLink.style.color = 'var(--accent)';
                adminItem.appendChild(adminLink);
                navMenu.appendChild(adminItem);

                const mobileDropdownMenu = document.getElementById('mobileDropdownMenu');
                const mobileAdminItem = document.createElement('li');
                mobileAdminItem.className = 'mobile-dropdown-item';
                const mobileAdminLink = document.createElement('a');
                mobileAdminLink.href = '/admin';
                mobileAdminLink.textContent = 'Admin Panel';
                mobileAdminLink.style.color = 'var(--accent)';
                mobileAdminItem.appendChild(mobileAdminLink);
                mobileDropdownMenu.appendChild(mobileAdminItem);
            }
        }
    } catch ( error ) {
        console.error('Error checking admin permissions:', error);
    }
}

// ===== АВТОРИЗАЦИЯ =====
async function loadAuthButtons() {
    try {
        const response = await fetch('/api/auth/me');
        if ( response.ok ) {
            const user = await response.json();
            const displayName = window.innerWidth < 480 ?
                user.nickname.substring(0, 10) + (
                                                   user.nickname.length > 10 ? '...' : ''
                                               ) :
                user.nickname;

            document.getElementById('authButtons').innerHTML = `
                <div class="user-info">
                    <div class="user-avatar">${user.nickname.charAt(0).toUpperCase()}</div>
                    <span>${displayName}</span>
                </div>
                <button class="logout-btn" onclick="logout()">
                    <i class="fas fa-sign-out-alt"></i> ${window.innerWidth < 480 ? '' : 'Logout'}
                </button>
            `;
        } else {
            document.getElementById('authButtons').innerHTML = `
                <a href="/login" class="login-btn">
                    <i class="fas fa-user"></i> ${window.innerWidth < 480 ? '' : 'Login'}
                </a>
            `;
        }
    } catch ( error ) {
        console.error('Error loading auth buttons:', error);
        document.getElementById('authButtons').innerHTML = `
            <a href="/login" class="login-btn">
                <i class="fas fa-user"></i> ${window.innerWidth < 480 ? '' : 'Login'}
            </a>
        `;
    }
}

// ===== МОБИЛЬНОЕ МЕНЮ =====
function toggleMobileMenu() {
    const mobileDropdown = document.getElementById('mobileDropdown');
    const toggleButton = document.querySelector('.mobile-menu-toggle');

    mobileDropdown.classList.toggle('active');

    const icon = toggleButton.querySelector('i');
    if ( mobileDropdown.classList.contains('active') ) {
        icon.className = 'fas fa-times';
    } else {
        icon.className = 'fas fa-bars';
    }
}

function closeMobileMenu() {
    const mobileDropdown = document.getElementById('mobileDropdown');
    const toggleButton = document.querySelector('.mobile-menu-toggle');

    mobileDropdown.classList.remove('active');
    toggleButton.querySelector('i').className = 'fas fa-bars';
}

// ===== ВЫХОД =====
async function logout() {
    try {
        const response = await fetch('/api/auth/logout', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            }
        });

        if ( response.ok ) {
            window.location.href = '/';
        }
    } catch ( error ) {
        console.error('Logout error:', error);
    }
}

// ===== ТЕМА =====
function initThemeToggle() {
    const themeToggle = document.getElementById('themeToggle');
    if ( !themeToggle ) return;

    const currentTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    updateThemeIcon(currentTheme);

    themeToggle.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('theme', next);
        updateThemeIcon(next);
    });
}

function updateThemeIcon(theme) {
    const themeToggle = document.getElementById('themeToggle');
    if ( !themeToggle ) return;
    const icon = themeToggle.querySelector('i');
    if ( icon ) {
        icon.className = theme === 'dark' ? 'fas fa-moon' : 'fas fa-sun';
    }
}

// ============================================
// СОБЫТИЯ
// ============================================

document.addEventListener('click', function (event) {
    const mobileDropdown = document.getElementById('mobileDropdown');
    const toggleButton = document.querySelector('.mobile-menu-toggle');

    if ( mobileDropdown && toggleButton &&
         !mobileDropdown.contains(event.target) &&
         !toggleButton.contains(event.target) ) {
        closeMobileMenu();
    }
});

window.addEventListener('resize', function () {
    if ( window.innerWidth > 768 ) {
        closeMobileMenu();
    }
    loadAuthButtons();
});

document.addEventListener('DOMContentLoaded', function () {
    loadNavigation();
    loadAuthButtons();
    initThemeToggle();
});