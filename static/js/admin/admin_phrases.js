const PHRASES_KEY = 'admin_phrases';

document.addEventListener('DOMContentLoaded', function () {
    loadPhrases();

    document.getElementById('newPhrase').addEventListener('keypress', function (e) {
        if ( e.key === 'Enter' ) {
            addPhrase();
        }
    });
});

function loadPhrases() {
    const phrasesGrid = document.getElementById('phrasesGrid');
    const emptyState = document.getElementById('emptyState');
    const phrases = getPhrases();

    phrasesGrid.innerHTML = '';

    if ( phrases.length === 0 ) {
        emptyState.style.display = 'block';
        phrasesGrid.style.display = 'none';
        return;
    }

    emptyState.style.display = 'none';
    phrasesGrid.style.display = 'grid';

    phrases.forEach((phrase, index) => {
        const phraseCard = document.createElement('div');
        phraseCard.className = 'phrase-card card';
        phraseCard.innerHTML = `
            <div class="phrase-text text-sm" style="line-height: 1.5; word-break: break-word; margin-bottom: 0.5rem;">${escapeHtml(phrase)}</div>
            <div class="phrase-actions flex-between" style="font-size: 0.8rem;">
                <span class="copy-hint text-muted">Click to copy</span>
                <button class="delete-btn btn btn-danger btn-small" onclick="deletePhrase(${index}, event)" style="padding: 0.2rem 0.6rem;">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        `;

        phraseCard.addEventListener('click', function (e) {
            if ( !e.target.closest('.delete-btn') ) {
                copyToClipboard(phrase);
            }
        });

        phrasesGrid.appendChild(phraseCard);
    });
}

function getPhrases() {
    const phrasesJson = localStorage.getItem(PHRASES_KEY);
    return phrasesJson ? JSON.parse(phrasesJson) : [];
}

function savePhrases(phrases) {
    localStorage.setItem(PHRASES_KEY, JSON.stringify(phrases));
}

function addPhrase() {
    const input = document.getElementById('newPhrase');
    const newPhrase = input.value.trim();

    if ( !newPhrase ) {
        showAlert('Please enter a phrase', 'error');
        return;
    }

    if ( newPhrase.length > 500 ) {
        showAlert('Phrase is too long (max 500 characters)', 'error');
        return;
    }

    const phrases = getPhrases();

    if ( phrases.includes(newPhrase) ) {
        showAlert('This phrase already exists', 'error');
        return;
    }

    phrases.push(newPhrase);
    savePhrases(phrases);
    input.value = '';
    loadPhrases();
    showAlert('Phrase added successfully', 'success');
}

function deletePhrase(index, event) {
    event.stopPropagation();

    if ( !confirm('Are you sure you want to delete this phrase?') ) {
        return;
    }

    const phrases = getPhrases();
    const deletedPhrase = phrases[index];
    phrases.splice(index, 1);
    savePhrases(phrases);
    loadPhrases();
    showAlert(`Phrase "${truncateText(deletedPhrase, 30)}" deleted`, 'success');
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showAlert('Copied to clipboard: ' + truncateText(text, 50), 'success');
    }).catch(err => {
        console.error('Clipboard error:', err);
        fallbackCopyToClipboard(text);
    });
}

function fallbackCopyToClipboard(text) {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.select();

    try {
        document.execCommand('copy');
        showAlert('Copied to clipboard: ' + truncateText(text, 50), 'success');
    } catch ( err ) {
        console.error('Fallback copy error:', err);
        showAlert('Copy failed', 'error');
    }

    document.body.removeChild(textArea);
}

function exportPhrases() {
    const phrases = getPhrases();

    if ( phrases.length === 0 ) {
        showAlert('No phrases to export', 'error');
        return;
    }

    const dataStr = JSON.stringify(phrases, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });

    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = `phrases_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showAlert(`Exported ${phrases.length} phrases`, 'success');
}

function importPhrases(event) {
    const file = event.target.files[0];
    if ( !file ) return;

    event.target.value = '';

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const importedPhrases = JSON.parse(e.target.result);

            if ( !Array.isArray(importedPhrases) ) {
                showAlert('Invalid file format. Expected array of phrases.', 'error');
                return;
            }

            const validPhrases = importedPhrases.filter(phrase =>
                                                            typeof phrase === 'string' && phrase.trim().length > 0 && phrase.length <= 500
            );

            if ( validPhrases.length === 0 ) {
                showAlert('No valid phrases in file', 'error');
                return;
            }

            const currentPhrases = getPhrases();
            const mergedPhrases = [...new Set([...currentPhrases, ...validPhrases])];

            if ( mergedPhrases.length > 1000 ) {
                showAlert(`Too many phrases. Only first 1000 will be saved.`, 'warning');
                mergedPhrases.splice(1000);
            }

            savePhrases(mergedPhrases);
            loadPhrases();

            const newPhrasesCount = mergedPhrases.length - currentPhrases.length;
            showAlert(
                newPhrasesCount > 0
                    ? `Imported ${newPhrasesCount} new phrases. Total: ${mergedPhrases.length}`
                    : 'All imported phrases already exist',
                'success'
            );

        } catch ( error ) {
            console.error('Import error:', error);
            showAlert('Error reading file. Make sure it is valid JSON.', 'error');
        }
    };

    reader.onerror = function () {
        showAlert('Error reading file', 'error');
    };

    reader.readAsText(file);
}

function clearAllPhrases() {
    if ( !confirm('Are you sure you want to delete ALL phrases? This cannot be undone.') ) {
        return;
    }

    if ( !confirm('Really delete all phrases?') ) {
        return;
    }

    localStorage.removeItem(PHRASES_KEY);
    loadPhrases();
    showAlert('All phrases deleted', 'success');
}

function showAlert(message, type) {
    const alert = document.getElementById('alertMessage');
    alert.textContent = message;
    alert.className = `alert alert-${type === 'success' ? 'success' : type === 'error' ? 'error' : 'warning'}`;
    alert.style.display = 'block';

    setTimeout(() => {
        alert.style.display = 'none';
    }, 4000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function truncateText(text, maxLength) {
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
}