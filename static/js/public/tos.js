async function loadPageContent() {
    try {
        const response = await fetch('/api/get/page_content/tos');

        if ( !response.ok ) {
            throw new Error('Failed to load page content');
        }

        const pageData = await response.json();

        document.getElementById('pageTitle').textContent = pageData.page_display || 'Terms of Service';
        document.getElementById('lastUpdated').textContent = `Last updated: ${new Date(pageData.last_updated * 1000).toLocaleDateString()}`;

        const contentDiv = document.getElementById('pageContent');
        if ( pageData.content ) {
            contentDiv.innerHTML = pageData.content;
            contentDiv.classList.remove('content-loading');
        } else {
            contentDiv.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Unable to Load Content</h3>
                    <p>We're having trouble loading the Terms of Service. Please try again later.</p>
                    <a href="/" class="btn btn-secondary mt-2">
                        <i class="fas fa-arrow-left"></i> Back to Home
                    </a>
                </div>
            `;
            contentDiv.classList.remove('content-loading');
        }

    } catch ( error ) {
        console.error('Error loading TOS:', error);
        const contentDiv = document.getElementById('pageContent');
        contentDiv.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Unable to Load Content</h3>
                <p>We're having trouble loading the Terms of Service. Please try again later.</p>
                <a href="/" class="btn btn-secondary mt-2">
                    <i class="fas fa-arrow-left"></i> Back to Home
                </a>
            </div>
        `;
        contentDiv.classList.remove('content-loading');
    }
}

document.addEventListener('DOMContentLoaded', loadPageContent);