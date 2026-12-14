document.addEventListener('DOMContentLoaded', function () {
    const tabBtns = document.querySelectorAll('[data-tab]');
    const authForms = {
        login: document.getElementById('loginForm'),
        register: document.getElementById('registerForm')
    };

    // Initial state
    const activeTab = 'login';
    tabBtns.forEach(btn => {
        if ( btn.dataset.tab === activeTab ) {
            btn.className = 'btn btn-primary btn-block';
            btn.style.cssText = 'flex: 1; background: var(--accent); color: var(--bg);';
        } else {
            btn.className = 'btn btn-secondary btn-block';
            btn.style.cssText = 'flex: 1; background: transparent; color: var(--text-secondary); border: none;';
        }
    });

    tabBtns.forEach(btn => {
        btn.addEventListener('click', function () {
            const targetTab = this.dataset.tab;

            // Update tabs
            tabBtns.forEach(b => {
                if ( b.dataset.tab === targetTab ) {
                    b.className = 'btn btn-primary btn-block';
                    b.style.cssText = 'flex: 1; background: var(--accent); color: var(--bg);';
                } else {
                    b.className = 'btn btn-secondary btn-block';
                    b.style.cssText = 'flex: 1; background: transparent; color: var(--text-secondary); border: none;';
                }
            });

            // Update forms
            Object.keys(authForms).forEach(key => {
                authForms[key].style.display = key === targetTab ? 'block' : 'none';
            });
        });
    });

    document.getElementById('loginForm').addEventListener('submit', function (e) {
        e.preventDefault();
        handleLogin();
    });

    document.getElementById('registerForm').addEventListener('submit', function (e) {
        e.preventDefault();
        handleRegister();
    });
});

async function handleLogin() {
    const formData = {
        username: document.getElementById('loginUsername').value,
        password: document.getElementById('loginPassword').value
    };

    const submitBtn = document.querySelector('#loginForm .btn-primary');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing In...';
    submitBtn.disabled = true;

    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify(formData),
            credentials: 'include'
        });

        const result = await response.json();

        if ( response.ok ) {
            showMessage('Login successful! Redirecting...', 'success');

            const safeRedirectResponse = await fetch('/api/auth/safe-redirect', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
                },
                body: JSON.stringify({
                                         redirect_url: new URLSearchParams(window.location.search).get('safe_redirect')
                                     })
            });

            let redirectUrl = '/';
            if ( safeRedirectResponse.ok ) {
                const safeData = await safeRedirectResponse.json();
                redirectUrl = safeData.redirect;
            }

            setTimeout(() => {
                window.location.href = redirectUrl;
            }, 1000);
        } else {
            showMessage('Login failed: ' + (
                result.error || 'Invalid credentials'
            ), 'error');
        }
    } catch ( error ) {
        console.error('Login error:', error);
        showMessage('Login failed. Please try again.', 'error');
    } finally {
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

async function handleRegister() {
    const formData = {
        nickname: document.getElementById('regNickname').value,
        password: document.getElementById('regPassword').value,
        user_group: 'PAX',
        subgroup: ''
    };

    if ( formData.password !== document.getElementById('regConfirmPassword').value ) {
        showMessage('Passwords do not match!', 'error');
        return;
    }

    if ( formData.password.length < 6 ) {
        showMessage('Password must be at least 6 characters long!', 'error');
        return;
    }

    const submitBtn = document.querySelector('#registerForm .btn-primary');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating Account...';
    submitBtn.disabled = true;

    try {
        const response = await fetch('/api/post/user', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content,
            },
            body: JSON.stringify(formData)
        });

        const result = await response.json();

        if ( response.ok ) {
            showMessage('Registration successful! Please login with your new account.', 'success');

            setTimeout(() => {
                // Switch to login tab
                const loginBtn = document.querySelector('[data-tab="login"]');
                loginBtn.click();
                document.getElementById('loginUsername').value = formData.nickname;
                document.getElementById('regNickname').value = '';
                document.getElementById('regPassword').value = '';
                document.getElementById('regConfirmPassword').value = '';
            }, 1500);
        } else {
            showMessage('Registration failed: ' + (
                result.error || 'Please try again'
            ), 'error');
        }
    } catch ( error ) {
        console.error('Registration error:', error);
        showMessage('Registration failed. Please try again.', 'error');
    } finally {
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

function showMessage(message, type) {
    const existingMessage = document.querySelector('.auth-message');
    if ( existingMessage ) {
        existingMessage.remove();
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `alert alert-${type === 'success' ? 'success' : 'error'} auth-message`;
    messageDiv.innerHTML = `
        <i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i>
        ${message}
    `;

    const card = document.querySelector('.card');
    card.parentNode.insertBefore(messageDiv, card);

    setTimeout(() => {
        if ( messageDiv.parentNode ) {
            messageDiv.remove();
        }
    }, 10000);
}