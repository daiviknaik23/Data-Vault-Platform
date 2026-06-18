/**
 * MediCare Health Portal — Client Application
 * Connects to DataVault API (localhost:3000) for authentication
 * Connects to MediCare server (localhost:3002) for portal-specific proxy endpoints
 */

const DATAVAULT_API = 'http://localhost:3000/api';
const MEDICARE_API  = '/api/datavault';

// ─── Session State ──────────────────────────────────────
let session = {
    token: null,
    username: null,
    isGuest: false,
    vaultConnected: false,
    categories: {},
    selectedCategories: [],
    fetchedData: {}
};

// ─── Utility ────────────────────────────────────────────

function $(id) { return document.getElementById(id); }

function showToast(msg, type = 'info') {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.className = 'toast ' + type;
    toast.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.add('hidden'), 4000);
}

async function api(url, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
}

// ─── Auth Screen ────────────────────────────────────────

function showAuthTab(tab) {
    const signinCard  = $('auth-card-signin');
    const registerCard = $('auth-card-register');
    if (tab === 'signin') {
        signinCard.classList.remove('hidden');
        registerCard.classList.add('hidden');
    } else {
        signinCard.classList.add('hidden');
        registerCard.classList.remove('hidden');
    }
}

async function handleAuthLogin(e) {
    e.preventDefault();
    const username = $('auth-username').value.trim();
    const password = $('auth-password').value;
    const btn = $('auth-btn-login');
    btn.disabled = true;
    btn.textContent = 'Connecting...';

    try {
        const data = await api(`${DATAVAULT_API}/auth/login`, {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
        session.token = data.token;
        session.username = username;
        session.isGuest = false;
        showToast('🔐 Authenticated with DataVault', 'success');
        enterPortal();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Connect Patient Chart`;
    }
}

async function handleAuthRegister(e) {
    e.preventDefault();
    const username = $('reg-username').value.trim();
    const email    = $('reg-email').value.trim();
    const password = $('reg-password').value;
    const btn = $('auth-btn-register');
    btn.disabled = true;
    btn.textContent = 'Creating...';

    try {
        await api(`${DATAVAULT_API}/auth/register`, {
            method: 'POST',
            body: JSON.stringify({ username, email, password })
        });
        showToast('✅ Account created! Signing you in...', 'success');
        // Auto-login after registration
        const loginData = await api(`${DATAVAULT_API}/auth/login`, {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
        session.token = loginData.token;
        session.username = username;
        session.isGuest = false;
        enterPortal();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg> Register on DataVault`;
    }
}

function enterAsGuest() {
    session.isGuest = true;
    session.username = 'Guest';
    session.token = null;
    enterPortal();
}

function enterPortal() {
    $('auth-screen').classList.add('hidden');
    $('store-wrapper').classList.remove('hidden');
    const greeting = $('nav-greeting');
    if (greeting) greeting.textContent = `Hello, ${session.username}`;

    // Update vault connect button state
    updateVaultUI();
}

function handleLogout() {
    session = { token: null, username: null, isGuest: false, vaultConnected: false, categories: {}, selectedCategories: [], fetchedData: {} };
    $('auth-screen').classList.remove('hidden');
    $('store-wrapper').classList.add('hidden');
    $('connected-banner').classList.add('hidden');
    $('patient-records-section').classList.add('hidden');
    showToast('Signed out', 'info');
}

// ─── Vault Connection UI ────────────────────────────────

function updateVaultUI() {
    const statusText = $('vault-status-text');
    const banner     = $('vault-banner');
    const connBanner = $('connected-banner');

    if (session.vaultConnected) {
        if (statusText) statusText.textContent = 'Connected ✓';
        if (banner) banner.classList.add('hidden');
        if (connBanner) {
            connBanner.classList.remove('hidden');
            const nameEl = connBanner.querySelector('.conn-name');
            if (nameEl) nameEl.textContent = session.username;
        }
    } else {
        if (statusText) statusText.textContent = session.token ? 'Ready' : 'Connect';
        if (banner) banner.classList.remove('hidden');
        if (connBanner) connBanner.classList.add('hidden');
    }
}

function showVaultModal() {
    if (session.isGuest) {
        showToast('🔒 Sign in with DataVault credentials to connect your vault.', 'error');
        return;
    }
    $('vault-modal').classList.remove('hidden');
    // If already have token, skip to step 2
    if (session.token) {
        showVaultStep('step-permission');
        loadVaultCategories();
    } else {
        showVaultStep('step-login');
    }
}

function closeVaultModal(e) {
    if (e && e.target !== e.currentTarget) return;
    $('vault-modal').classList.add('hidden');
}

function showVaultStep(stepId) {
    document.querySelectorAll('.vault-step').forEach(el => el.classList.add('hidden'));
    $(stepId).classList.remove('hidden');
}

// Step 1: Vault Login (redundant if already signed in from auth screen)
async function handleVaultLogin(e) {
    e.preventDefault();
    const username = $('vault-username').value.trim();
    const password = $('vault-password').value;
    const btn = $('btn-vault-login');
    btn.disabled = true;
    btn.textContent = 'Verifying...';

    try {
        const data = await api(`${DATAVAULT_API}/auth/login`, {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
        session.token = data.token;
        session.username = username;
        showToast('✅ DataVault credentials verified', 'success');
        showVaultStep('step-permission');
        loadVaultCategories();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Verify Credentials';
    }
}

// Step 2: Load categories and show permission request
async function loadVaultCategories() {
    const container = $('perm-categories');
    container.innerHTML = '<div class="perm-loading">Scanning vault categories...</div>';

    try {
        // Register the MediCare app with DataVault (idempotent)
        await api(`${MEDICARE_API}/register-app`, {
            method: 'POST',
            body: JSON.stringify({ vaultToken: session.token })
        });

        // Load the user's vault categories
        const catData = await api(`${MEDICARE_API}/vault-categories`, {
            method: 'POST',
            body: JSON.stringify({ vaultToken: session.token })
        });

        session.categories = catData.categories || {};
        const cats = Object.keys(session.categories);

        if (cats.length === 0) {
            container.innerHTML = `
                <div class="perm-empty">
                    <p>No data categories found in your vault.</p>
                    <p style="font-size:0.85rem;opacity:0.7">Add data at <a href="http://localhost:3000" target="_blank">DataVault</a> first, then reconnect.</p>
                </div>`;
            return;
        }

        // Render category checkboxes
        const icons = { personal: '👤', medical: '🩺', financial: '💳', contacts: '📞', documents: '📄' };
        container.innerHTML = cats.map(cat => `
            <label class="perm-category-item">
                <input type="checkbox" value="${cat}" checked>
                <span class="perm-cat-icon">${icons[cat] || '📁'}</span>
                <div>
                    <strong>${cat.charAt(0).toUpperCase() + cat.slice(1)}</strong>
                    <span>${session.categories[cat].count} item${session.categories[cat].count !== 1 ? 's' : ''}</span>
                </div>
            </label>
        `).join('');
    } catch (err) {
        container.innerHTML = `<div class="perm-empty" style="color:var(--danger)">Error: ${err.message}</div>`;
        showToast(err.message, 'error');
    }
}

// Step 2 → 3: Request permission
async function requestPermission() {
    const checked = [...document.querySelectorAll('#perm-categories input:checked')].map(cb => cb.value);
    if (checked.length === 0) {
        showToast('Select at least one health category', 'error');
        return;
    }
    // Save which categories the user selected
    session.selectedCategories = checked;
    const duration = parseInt($('perm-duration').value);

    try {
        showToast('Sending handshake request...', 'info');
        await api(`${MEDICARE_API}/request-data`, {
            method: 'POST',
            body: JSON.stringify({
                vaultToken: session.token,
                categories: checked,
                duration
            })
        });
        showVaultStep('step-waiting');
        showToast('📬 Permission request sent! Approve it in DataVault.', 'success');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// Step 3: Poll for approval
async function checkPermissionStatus() {
    try {
        showToast('Checking approval status...', 'info');
        const result = await api(`${MEDICARE_API}/check-permission`, {
            method: 'POST',
            body: JSON.stringify({ vaultToken: session.token })
        });

        if (result.status === 'approved') {
            showToast('🎉 Permission approved! Loading health data...', 'success');
            await fetchAndDisplayData();
        } else if (result.status === 'pending') {
            showToast('⏳ Still waiting for approval. Open DataVault to approve.', 'info');
        } else if (result.status === 'rejected') {
            showToast('❌ Permission was rejected.', 'error');
            showVaultStep('step-permission');
        } else {
            showToast('Permission not found. Try requesting again.', 'error');
            showVaultStep('step-permission');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// Step 4: Fetch ONLY user-selected categories and show success
async function fetchAndDisplayData() {
    const preview = $('done-data-preview');
    preview.innerHTML = '<div class="perm-loading">Decrypting health records...</div>';

    try {
        // Only fetch categories the user explicitly selected
        const categoriesToFetch = session.selectedCategories.length > 0
            ? session.selectedCategories
            : Object.keys(session.categories);
        const allData = {};
        let totalItems = 0;

        for (const cat of categoriesToFetch) {
            try {
                const result = await api(`${MEDICARE_API}/fetch-data`, {
                    method: 'POST',
                    body: JSON.stringify({
                        vaultToken: session.token,
                        category: cat
                    })
                });
                allData[cat] = result.data || [];
                totalItems += allData[cat].length;
            } catch {
                allData[cat] = [];
            }
        }

        session.fetchedData = allData;
        session.vaultConnected = true;

        // Render preview in done-step
        const icons = { personal: '👤', medical: '🩺', financial: '💳', contacts: '📞', documents: '📄' };
        preview.innerHTML = categoriesToFetch.map(cat => `
            <div class="done-preview-item">
                <span>${icons[cat] || '📁'} ${cat.charAt(0).toUpperCase() + cat.slice(1)}</span>
                <span class="done-preview-count">${(allData[cat] || []).length} records</span>
            </div>
        `).join('');

        showVaultStep('step-done');
        updateVaultUI();
        updateCheckoutUI();
        renderPatientRecords();
        showToast(`🔬 ${totalItems} health records decrypted successfully`, 'success');
    } catch (err) {
        preview.innerHTML = `<div style="color:var(--danger)">Decryption error: ${err.message}</div>`;
        showToast(err.message, 'error');
    }
}

// ─── Checkout / Intake ──────────────────────────────────

function updateCheckoutUI() {
    const card = $('checkout-card');
    const intakeStatus = $('intake-status');
    const recordsCount = $('records-unlocked-count');
    const orderBtn = $('btn-place-order');

    if (!session.vaultConnected) return;

    // Only show categories the user selected/approved
    const categories = session.selectedCategories.length > 0
        ? session.selectedCategories
        : Object.keys(session.fetchedData);

    const icons = { personal: '👤', medical: '🩺', financial: '💳', contacts: '📞', documents: '📄' };

    card.innerHTML = `
        <div class="checkout-filled">
            <div class="checkout-header-row">
                <span class="checkout-filled-icon">🟢</span>
                <div>
                    <strong>Patient Chart Active</strong>
                    <p>Data decrypted from ${session.username}'s vault</p>
                </div>
            </div>
            <div class="checkout-items">
                ${categories.map(cat => {
                    const items = session.fetchedData[cat] || [];
                    return `
                        <div class="checkout-cat-item">
                            <div class="checkout-cat-header">
                                <span>${icons[cat] || '📁'} ${cat.charAt(0).toUpperCase() + cat.slice(1)}</span>
                                <span class="checkout-cat-count">${items.length} entries</span>
                            </div>
                            ${items.length > 0 ? `
                                <div class="checkout-cat-details">
                                    ${items.slice(0, 3).map(item => `
                                        <div class="checkout-data-row">
                                            <span class="data-label">${item.label || 'Record'}</span>
                                            <span class="data-value">${maskValue(item.data || '—')}</span>
                                        </div>
                                    `).join('')}
                                    ${items.length > 3 ? `<div class="checkout-data-row more">+ ${items.length - 3} more...</div>` : ''}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;

    if (intakeStatus) {
        intakeStatus.textContent = 'Verified ✓';
        intakeStatus.style.color = 'var(--success, #10b981)';
    }
    if (recordsCount) recordsCount.textContent = `${categories.length} Categories`;
    if (orderBtn) orderBtn.disabled = false;
}

// ─── Patient Records Display ────────────────────────────

function renderPatientRecords() {
    const section = $('patient-records-section');
    const grid = $('records-grid');
    const badge = $('records-source-badge');

    if (!session.vaultConnected || Object.keys(session.fetchedData).length === 0) {
        section.classList.add('hidden');
        return;
    }

    section.classList.remove('hidden');
    badge.textContent = `Source: ${session.username}'s DataVault`;

    const allVaultCategories = Object.keys(session.categories);
    const selectedCats = session.selectedCategories.length > 0
        ? session.selectedCategories
        : Object.keys(session.fetchedData);

    const icons = { personal: '👤', medical: '🩺', financial: '💳', contacts: '📞', documents: '📄', credentials: '🔑', preferences: '⚙️', other: '📦' };
    const descriptions = {
        personal: 'Name, age, address, and identification',
        medical: 'Health records, diagnoses, allergies, and prescriptions',
        financial: 'Insurance, billing, and payment info',
        contacts: 'Emergency contacts and family members',
        documents: 'Lab reports, certificates, and scans',
        credentials: 'Login credentials and API keys',
        preferences: 'App settings and preferences',
        other: 'Miscellaneous data'
    };

    let html = '';

    // Render selected (approved) categories with actual data
    for (const cat of selectedCats) {
        const items = session.fetchedData[cat] || [];
        html += `
            <div class="record-category-card">
                <div class="record-cat-header">
                    <div class="record-cat-icon">${icons[cat] || '📁'}</div>
                    <h4>${cat.charAt(0).toUpperCase() + cat.slice(1)} Records</h4>
                    <span class="record-cat-count">${items.length} item${items.length !== 1 ? 's' : ''}</span>
                </div>
                <div class="record-items">
                    ${items.length > 0
                        ? items.map(item => {
                            const displayValue = formatDataValue(item.data);
                            return `
                                <div class="record-item">
                                    <span class="record-item-label">${item.label || 'Record'}</span>
                                    <span class="record-item-value">${displayValue}</span>
                                </div>
                            `;
                          }).join('')
                        : `<div class="record-empty">No ${cat} data stored in vault yet</div>`
                    }
                </div>
            </div>
        `;
    }

    // Show non-selected vault categories as "not requested"
    const notSelected = allVaultCategories.filter(c => !selectedCats.includes(c));
    for (const cat of notSelected) {
        html += `
            <div class="record-no-access">
                <strong>${icons[cat] || '📁'} ${cat.charAt(0).toUpperCase() + cat.slice(1)}</strong>
                Access not requested — ${descriptions[cat] || 'data'} remains encrypted in vault
            </div>
        `;
    }

    grid.innerHTML = html;

    // Scroll to records section
    setTimeout(() => section.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
}

function formatDataValue(data) {
    if (data === null || data === undefined) return '—';
    if (typeof data === 'string') {
        // Detect base64 data strings
        if (data.startsWith('data:') || (data.length > 200 && /^[A-Za-z0-9+/=]+$/.test(data.substring(0, 100)))) {
            return `<span style="color:var(--text-muted);font-size:0.78rem;">📎 Binary data (${formatFileSize(data.length)})</span>`;
        }
        return escapeHtml(data);
    }
    if (typeof data === 'number' || typeof data === 'boolean') return String(data);
    // If data is an object, check if it's a file object
    if (typeof data === 'object') {
        // Detect file objects (e.g. { fileName, fileType, fileData, fileSize })
        if (data.fileData && data.fileName) {
            const sizeStr = data.fileSize ? formatFileSize(data.fileSize) : '';
            const icon = getFileIcon(data.fileType || data.fileName);
            return `
                <div class="record-file-preview">
                    <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.4rem;">
                        <span style="font-size:1.2rem;">${icon}</span>
                        <div>
                            <div style="font-weight:600;font-size:0.82rem;">${escapeHtml(data.fileName)}</div>
                            <div style="font-size:0.72rem;color:var(--text-sec)">${escapeHtml(data.fileType || 'file')} ${sizeStr ? '• ' + sizeStr : ''}</div>
                        </div>
                    </div>
                    <button class="btn-file-download" onclick="downloadVaultFile('${escapeHtml(data.fileName)}', '${escapeHtml(data.fileType || 'application/octet-stream')}', this)" data-filedata="${data.fileData.substring(0, 50)}...">
                        ⬇ Download File
                    </button>
                </div>
            `;
        }

        const entries = Object.entries(data);
        if (entries.length === 0) return '—';
        return entries.map(([k, v]) => {
            // Skip rendering raw base64 / binary values
            if (typeof v === 'string' && v.length > 200) {
                if (v.startsWith('data:') || /^[A-Za-z0-9+/=]+$/.test(v.substring(0, 80))) {
                    return `<div style="font-size:0.8rem;"><span style="color:var(--text-sec)">${escapeHtml(k)}:</span> <span style="color:var(--text-muted)">📎 Binary data</span></div>`;
                }
                // Long text — truncate
                return `<div style="font-size:0.8rem;"><span style="color:var(--text-sec)">${escapeHtml(k)}:</span> ${escapeHtml(v.substring(0, 120))}…</div>`;
            }
            // Nested file object (e.g. medicalReport: { fileName, fileData, ... })
            if (typeof v === 'object' && v !== null && v.fileData && v.fileName) {
                const sizeStr = v.fileSize ? formatFileSize(v.fileSize) : '';
                const icon = getFileIcon(v.fileType || v.fileName);
                return `
                    <div style="font-size:0.8rem;margin:0.5rem 0;">
                        <span style="color:var(--text-sec)">${escapeHtml(k)}:</span>
                        <div class="record-file-preview">
                            <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.4rem;">
                                <span style="font-size:1.2rem;">${icon}</span>
                                <div>
                                    <div style="font-weight:600;font-size:0.82rem;">${escapeHtml(v.fileName)}</div>
                                    <div style="font-size:0.72rem;color:var(--text-sec)">${escapeHtml(v.fileType || 'file')} ${sizeStr ? '• ' + sizeStr : ''}</div>
                                </div>
                            </div>
                            <button class="btn-file-download" onclick="downloadVaultFile('${escapeHtml(v.fileName)}', '${escapeHtml(v.fileType || 'application/octet-stream')}', this)">
                                ⬇ Download File
                            </button>
                        </div>
                    </div>
                `;
            }
            // Other nested objects — stringify but truncate if too long
            if (typeof v === 'object' && v !== null) {
                const jsonStr = JSON.stringify(v);
                if (jsonStr.length > 200) {
                    return `<div style="font-size:0.8rem;"><span style="color:var(--text-sec)">${escapeHtml(k)}:</span> <span style="color:var(--text-muted)">📎 Complex data (${Object.keys(v).length} fields)</span></div>`;
                }
                return `<div style="font-size:0.8rem;"><span style="color:var(--text-sec)">${escapeHtml(k)}:</span> ${escapeHtml(jsonStr)}</div>`;
            }
            return `<div style="font-size:0.8rem;"><span style="color:var(--text-sec)">${escapeHtml(k)}:</span> ${escapeHtml(String(v))}</div>`;
        }).join('');
    }
    return escapeHtml(String(data));
}

function formatFileSize(bytes) {
    if (typeof bytes === 'string') bytes = bytes.length; // estimate from base64 length
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function getFileIcon(typeOrName) {
    const t = (typeOrName || '').toLowerCase();
    if (t.includes('pdf')) return '📄';
    if (t.includes('image') || t.includes('png') || t.includes('jpg') || t.includes('jpeg')) return '🖼️';
    if (t.includes('word') || t.includes('doc')) return '📝';
    if (t.includes('excel') || t.includes('xls') || t.includes('csv')) return '📊';
    if (t.includes('text')) return '📃';
    return '📎';
}

function downloadVaultFile(fileName, fileType, btnEl) {
    // Find the file data from session — search both top-level and nested properties
    const allItems = Object.values(session.fetchedData).flat();
    for (const item of allItems) {
        if (!item.data || typeof item.data !== 'object') continue;

        // Check top-level: item.data IS the file object
        if (item.data.fileName === fileName && item.data.fileData) {
            triggerDownload(item.data.fileData, fileName, fileType);
            return;
        }

        // Check nested: item.data.someKey IS the file object (e.g. item.data.medicalReport)
        for (const val of Object.values(item.data)) {
            if (val && typeof val === 'object' && val.fileName === fileName && val.fileData) {
                triggerDownload(val.fileData, fileName, fileType);
                return;
            }
        }
    }
    showToast('File data not found', 'error');
}

function triggerDownload(fileData, fileName, fileType) {
    let dataUrl = fileData;
    if (!dataUrl.startsWith('data:')) {
        dataUrl = `data:${fileType};base64,${dataUrl}`;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`📄 Downloaded: ${fileName}`, 'success');
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function maskValue(val) {
    if (typeof val !== 'string') val = JSON.stringify(val);
    if (val.length <= 4) return val;
    return val.substring(0, 3) + '•••' + val.substring(val.length - 2);
}

function confirmCheckin() {
    if (!session.vaultConnected) {
        showToast('Connect your DataVault first', 'error');
        return;
    }
    showToast('✅ Clinical intake confirmed! Patient chart is active.', 'success');
    const btn = $('btn-place-order');
    if (btn) {
        btn.textContent = '✓ Intake Confirmed';
        btn.disabled = true;
        btn.style.background = 'var(--success, #10b981)';
    }
}

// ─── Service Cards ──────────────────────────────────────

function openService(service) {
    if (!session.vaultConnected && !session.isGuest) {
        showToast('🔐 Connect your DataVault to access patient services', 'info');
        const section = $('appointment-booking-section');
        if (section) section.scrollIntoView({ behavior: 'smooth' });
        return;
    }

    const messages = {
        appointment: '🩺 Book Consultation — Select your doctor and time slot from patient dashboard.',
        reports: '🔬 Lab Reports — Your decrypted diagnostics are synced from DataVault.',
        prescriptions: '💊 Prescriptions — Active dosage information loaded from medical vault.',
        emergency: '🚨 Emergency Contact — Alert system ready. Vault emergency contacts loaded.'
    };

    showToast(messages[service] || 'Service launched', 'success');
}

// ─── Keyboard Shortcuts ─────────────────────────────────

document.addEventListener('keydown', (e) => {
    // Escape closes modal
    if (e.key === 'Escape') {
        const modal = $('vault-modal');
        if (modal && !modal.classList.contains('hidden')) {
            closeVaultModal();
        }
    }
});

// ─── Init ───────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    // Full reset — force auth screen on every page load/refresh
    session = { token: null, username: null, isGuest: false, vaultConnected: false, categories: {}, selectedCategories: [], fetchedData: {} };

    // Show auth, hide portal
    $('auth-screen').classList.remove('hidden');
    $('store-wrapper').classList.add('hidden');

    // Reset all connected-state UI elements
    const connBanner = $('connected-banner');
    if (connBanner) connBanner.classList.add('hidden');

    const patientRecords = $('patient-records-section');
    if (patientRecords) patientRecords.classList.add('hidden');

    const vaultBanner = $('vault-banner');
    if (vaultBanner) vaultBanner.classList.remove('hidden');

    const vaultModal = $('vault-modal');
    if (vaultModal) vaultModal.classList.add('hidden');

    // Reset navbar text
    const greeting = $('nav-greeting');
    if (greeting) greeting.textContent = 'Hello, Guest';

    const vaultStatus = $('vault-status-text');
    if (vaultStatus) vaultStatus.textContent = 'Connect';

    // Reset intake form
    const intakeStatus = $('intake-status');
    if (intakeStatus) {
        intakeStatus.textContent = 'Unverified';
        intakeStatus.style.color = 'var(--danger)';
    }

    const recordsCount = $('records-unlocked-count');
    if (recordsCount) recordsCount.textContent = '0 Categories';

    const orderBtn = $('btn-place-order');
    if (orderBtn) {
        orderBtn.disabled = true;
        orderBtn.textContent = 'Confirm Clinical Intake';
        orderBtn.style.background = '';
    }

    // Reset checkout card to default empty state
    const checkoutCard = $('checkout-card');
    if (checkoutCard) {
        checkoutCard.innerHTML = `
            <div class="checkout-empty">
                <div class="checkout-empty-icon">🔐</div>
                <h3>Connect Patient Vault to Auto-Fill Chart</h3>
                <p>Link your DataVault credentials to populate patient info, medical categories, and allergy records automatically.</p>
                <button class="btn-vault-connect" onclick="showVaultModal()">Authorize Handshake</button>
            </div>
        `;
    }

    // Clear form inputs (browser auto-fill protection)
    document.querySelectorAll('#auth-screen input').forEach(el => el.value = '');
});

// ─── Auto-check permission on tab focus ─────────────────
// When user switches back to MediCare tab after revoking in DataVault,
// detect the revocation and reset the UI automatically.

document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;                      // only check when tab becomes visible
    if (!session.vaultConnected || !session.token) return;  // only check if we think we're connected

    try {
        const result = await api(`${MEDICARE_API}/check-permission`, {
            method: 'POST',
            body: JSON.stringify({ vaultToken: session.token })
        });

        // If permission was revoked or not found, disconnect
        if (result.status === 'revoked' || result.status === 'rejected' || result.status === 'not_found') {
            handleVaultRevoked();
        }
    } catch {
        // Silently fail — don't break the UI if the server is down
    }
});

function handleVaultRevoked() {
    // Reset vault connection state but keep the user logged in
    session.vaultConnected = false;
    session.fetchedData = {};
    session.selectedCategories = [];
    session.categories = {};

    // Reset vault status in navbar
    const vaultStatus = $('vault-status-text');
    if (vaultStatus) vaultStatus.textContent = 'Revoked';

    // Hide connected banner, show vault prompt banner
    const connBanner = $('connected-banner');
    if (connBanner) connBanner.classList.add('hidden');

    const vaultBanner = $('vault-banner');
    if (vaultBanner) vaultBanner.classList.remove('hidden');

    // Hide patient records section
    const patientRecords = $('patient-records-section');
    if (patientRecords) patientRecords.classList.add('hidden');

    // Reset checkout card
    const checkoutCard = $('checkout-card');
    if (checkoutCard) {
        checkoutCard.innerHTML = `
            <div class="checkout-empty">
                <div class="checkout-empty-icon">🚫</div>
                <h3>Access Revoked</h3>
                <p>Your DataVault permission was revoked. Reconnect to restore patient records.</p>
                <button class="btn-vault-connect" onclick="showVaultModal()">Reconnect Vault</button>
            </div>
        `;
    }

    // Reset intake summary
    const intakeStatus = $('intake-status');
    if (intakeStatus) {
        intakeStatus.textContent = 'Revoked';
        intakeStatus.style.color = 'var(--danger)';
    }

    const recordsCount = $('records-unlocked-count');
    if (recordsCount) recordsCount.textContent = '0 Categories';

    const orderBtn = $('btn-place-order');
    if (orderBtn) {
        orderBtn.disabled = true;
        orderBtn.textContent = 'Confirm Clinical Intake';
        orderBtn.style.background = '';
    }

    showToast('🚫 DataVault permission was revoked. Patient records cleared.', 'error');
}
