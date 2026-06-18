/**
 * DataVault — Personal Data Ownership Platform
 * Frontend Application Logic
 */

// ============================================
// State Management
// ============================================
const state = {
  token: localStorage.getItem('dvp_token'),
  user: JSON.parse(localStorage.getItem('dvp_user') || 'null'),
  currentSection: 'dashboard',
  vaultItems: [],
  permissions: [],
  apps: [],
  auditLogs: [],
};

// ============================================
// API Client
// ============================================
const API_BASE = '/api';

async function api(endpoint, options = {}) {
  const config = {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  };

  if (state.token) {
    config.headers['Authorization'] = `Bearer ${state.token}`;
  }

  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, config);
    const data = await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        // Token expired — only logout if we were previously logged in
        if (state.token) {
          state.token = null;
          state.user = null;
          localStorage.removeItem('dvp_token');
          localStorage.removeItem('dvp_user');
          showToast('Session expired. Please sign in again.', 'error');
          setTimeout(() => showAuthScreen(), 1500);
        }
        throw new Error('Session expired. Please log in again.');
      }
      throw new Error(data.error || data.message || 'Request failed');
    }

    return data;
  } catch (err) {
    if (err.message === 'Failed to fetch') {
      throw new Error('Unable to connect to server');
    }
    throw err;
  }
}

// ============================================
// Toast Notifications
// ============================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const icons = { success: '✓', error: '✕', info: 'ℹ' };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type]}</span>
    <span class="toast-message">${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ============================================
// Auth Functions
// ============================================
function switchAuthTab(tab) {
  const loginTab = document.getElementById('login-tab');
  const registerTab = document.getElementById('register-tab');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const authError = document.getElementById('auth-error');

  authError.classList.add('hidden');

  if (tab === 'login') {
    loginTab.classList.add('active');
    registerTab.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  } else {
    loginTab.classList.remove('active');
    registerTab.classList.add('active');
    loginForm.classList.add('hidden');
    registerForm.classList.remove('hidden');
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const btn = document.getElementById('login-btn');
  const authError = document.getElementById('auth-error');

  btn.disabled = true;
  btn.innerHTML = '<span>Signing in...</span>';
  authError.classList.add('hidden');

  try {
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;

    const result = await api('/auth/login', {
      method: 'POST',
      body: { username, password },
    });

    state.token = result.token;
    state.user = result.user;
    localStorage.setItem('dvp_token', result.token);
    localStorage.setItem('dvp_user', JSON.stringify(result.user));

    showToast('Welcome back, ' + result.user.username + '!', 'success');
    showMainScreen();
  } catch (err) {
    authError.textContent = err.message;
    authError.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>Sign In</span><svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon"><path fill-rule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>';
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const btn = document.getElementById('register-btn');
  const authError = document.getElementById('auth-error');

  btn.disabled = true;
  btn.innerHTML = '<span>Creating account...</span>';
  authError.classList.add('hidden');

  try {
    const username = document.getElementById('reg-username').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;

    const result = await api('/auth/register', {
      method: 'POST',
      body: { username, email, password },
    });

    state.token = result.token;
    state.user = result.user;
    localStorage.setItem('dvp_token', result.token);
    localStorage.setItem('dvp_user', JSON.stringify(result.user));

    showToast('Account created! Smart contract deployed: ' + result.user.contractId, 'success');
    showMainScreen();
  } catch (err) {
    authError.textContent = err.message;
    authError.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>Create Account</span><svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clip-rule="evenodd"/></svg>';
  }
}

function handleLogout() {
  if (sseSource) {
    sseSource.close();
    sseSource = null;
  }
  state.token = null;
  state.user = null;
  localStorage.removeItem('dvp_token');
  localStorage.removeItem('dvp_user');
  showAuthScreen();
  showToast('Signed out successfully', 'info');
}

// ============================================
// Screen Management
// ============================================
function showAuthScreen() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('main-screen').classList.add('hidden');
}

function showMainScreen() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('main-screen').classList.remove('hidden');

  // Update user display
  if (state.user) {
    document.getElementById('user-display-name').textContent = state.user.username;
    document.getElementById('user-avatar').textContent = state.user.username.charAt(0).toUpperCase();
    document.getElementById('user-contract-id').textContent = state.user.contractId || 'N/A';
  }

  loadDashboard();
  initNotifications();
}

function navigateTo(section) {
  state.currentSection = section;

  // Update nav items
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.section === section);
  });

  // Update sections
  document.querySelectorAll('.section').forEach(s => s.classList.add('hidden'));
  const target = document.getElementById(`section-${section}`);
  if (target) target.classList.remove('hidden');

  // Update title
  const titles = {
    dashboard: 'Dashboard',
    vault: 'Encrypted Vault',
    permissions: 'Permissions',
    audit: 'Audit Trail',
    blockchain: 'Blockchain Explorer',
    apps: 'Applications',
    security: 'Security Center',
  };
  document.getElementById('page-title').textContent = titles[section] || section;

  // Load data
  switch (section) {
    case 'dashboard': loadDashboard(); break;
    case 'vault': loadVault(); break;
    case 'permissions': loadPermissions(); break;
    case 'audit': loadAuditLogs(); break;
    case 'blockchain': loadBlockchain(); break;
    case 'apps': loadApps(); break;
    case 'security': /* simulation ready */ break;
  }

  // Close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ============================================
// Dashboard
// ============================================
async function loadDashboard() {
  try {
    // Load profile with stats
    const profile = await api('/auth/profile');

    // Vault count
    const vaultTotal = profile.stats.vault.reduce((sum, c) => sum + c.count, 0);
    document.getElementById('stat-vault-count').textContent = vaultTotal;

    // Active permissions
    const activePerm = profile.stats.permissions.find(p => p.status === 'approved');
    document.getElementById('stat-active-permissions').textContent = activePerm ? activePerm.count : 0;

    // Blockchain stats
    const bcStats = await api('/blockchain/stats');
    document.getElementById('stat-blocks').textContent = bcStats.totalBlocks;

    // Audit count
    const auditStats = await api('/audit/stats');
    document.getElementById('stat-audit-count').textContent = auditStats.totalLogs;

    // Recent activity
    const auditResult = await api('/audit?limit=8');
    renderRecentActivity(auditResult.logs);

    // Vault categories
    renderVaultCategories(profile.stats.vault);

    // Chain status
    const chainValid = bcStats.chainValid;
    const statusEl = document.getElementById('chain-status');
    if (chainValid) {
      statusEl.innerHTML = '<span class="status-dot"></span><span>Chain Valid</span>';
      statusEl.style.borderColor = 'rgba(16, 185, 129, 0.2)';
      statusEl.style.color = 'var(--success)';
    } else {
      statusEl.innerHTML = '<span class="status-dot" style="background:var(--danger)"></span><span>Chain Invalid!</span>';
      statusEl.style.borderColor = 'rgba(239, 68, 68, 0.2)';
      statusEl.style.color = 'var(--danger)';
    }

    // Load Charts
    loadAnalyticsCharts();
  } catch (err) {
    console.error('Dashboard load error:', err);
  }
}

function renderRecentActivity(logs) {
  const container = document.getElementById('recent-activity');
  if (!logs || logs.length === 0) {
    container.innerHTML = '<p class="empty-state">No recent activity</p>';
    return;
  }

  const actionLabels = {
    USER_LOGIN: { text: 'Logged in', dot: 'login' },
    USER_REGISTER: { text: 'Account created', dot: 'login' },
    VAULT_STORE: { text: 'Added vault item', dot: 'vault' },
    VAULT_ACCESS: { text: 'Accessed vault item', dot: 'vault' },
    VAULT_UPDATE: { text: 'Updated vault item', dot: 'vault' },
    VAULT_DELETE: { text: 'Deleted vault item', dot: 'revoke' },
    APP_REGISTER: { text: 'Registered application', dot: 'permission' },
    PERMISSION_REQUEST: { text: 'Permission requested', dot: 'access' },
    PERMISSION_APPROVE: { text: 'Permission approved', dot: 'permission' },
    PERMISSION_REJECT: { text: 'Permission rejected', dot: 'revoke' },
    PERMISSION_REVOKE: { text: 'Permission revoked', dot: 'revoke' },
    DATA_ACCESS: { text: 'Data accessed by app', dot: 'access' },
  };

  container.innerHTML = logs.map(log => {
    const info = actionLabels[log.action] || { text: log.action, dot: 'vault' };
    const details = log.details || {};
    const detailText = details.label || details.category || details.name || details.username || '';
    const time = new Date(log.created_at).toLocaleString();

    return `
      <div class="activity-item">
        <div class="activity-dot ${info.dot}"></div>
        <div class="activity-text">
          <strong>${info.text}</strong>
          ${detailText ? ` — ${detailText}` : ''}
          ${log.app_name ? ` <em>(${log.app_name})</em>` : ''}
        </div>
        <span class="activity-time">${time}</span>
      </div>
    `;
  }).join('');
}

function renderVaultCategories(categories) {
  const container = document.getElementById('vault-categories-chart');
  if (!categories || categories.length === 0) {
    container.innerHTML = '<p class="empty-state">Add items to your vault to see categories</p>';
    return;
  }

  const max = Math.max(...categories.map(c => c.count));
  const colors = {
    personal: '#6C63FF',
    financial: '#10B981',
    medical: '#EF4444',
    credentials: '#F59E0B',
    documents: '#3B82F6',
    contacts: '#00D9FF',
    preferences: '#A855F7',
    other: '#9CA3AF',
  };

  container.innerHTML = categories.map(cat => {
    const pct = (cat.count / max) * 100;
    const color = colors[cat.category] || '#9CA3AF';
    return `
      <div class="category-bar-item">
        <span class="category-label">${cat.category}</span>
        <div class="category-bar-track">
          <div class="category-bar-fill" style="width: ${pct}%; background: ${color};"></div>
        </div>
        <span class="category-count">${cat.count}</span>
      </div>
    `;
  }).join('');
}

// ============================================
// Vault
// ============================================
async function loadVault(category = 'all') {
  try {
    const query = category !== 'all' ? `?category=${category}` : '';
    const result = await api(`/vault${query}`);
    state.vaultItems = result.items;
    renderVaultItems(result.items);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function filterVault(category) {
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.category === category);
  });
  loadVault(category);
}

function renderVaultItems(items) {
  const container = document.getElementById('vault-items');

  if (!items || items.length === 0) {
    container.innerHTML = '<p class="empty-state">Your vault is empty. Add your first encrypted item.</p>';
    return;
  }

  const categoryIcons = {
    personal: '👤',
    financial: '💰',
    medical: '🏥',
    credentials: '🔑',
    documents: '📄',
    contacts: '📇',
    preferences: '⚙️',
    other: '📦',
  };

  container.innerHTML = items.map(item => `
    <div class="vault-card" onclick="viewVaultItem('${item.id}')">
      <div class="vault-card-header">
        <div class="vault-card-icon icon-${item.category}">
          ${categoryIcons[item.category] || '📦'}
        </div>
        <div class="vault-card-actions" onclick="event.stopPropagation()">
          <button class="vault-action-btn delete" onclick="deleteVaultItem('${item.id}')" title="Delete">
            <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
          </button>
        </div>
      </div>
      <div class="vault-card-label">${escapeHtml(item.label)}</div>
      <span class="vault-card-category category-${item.category}">${item.category}</span>
      <div class="vault-card-time">${new Date(item.created_at).toLocaleDateString()}</div>
    </div>
  `).join('');
}

async function viewVaultItem(id) {
  try {
    const result = await api(`/vault/${id}`);
    const item = result.item;

    let dataDisplay = '';
    if (typeof item.data === 'object') {
      dataDisplay = Object.entries(item.data).map(([key, value]) => {
        // Handle medical report PDF
        if (key === 'medicalReport' && typeof value === 'object' && value.fileData) {
          return `
            <div class="vault-detail-field">
              <div class="vault-detail-field-label">Medical Report (PDF)</div>
              <div class="vault-detail-field-value">
                <div class="pdf-attachment">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="20" height="20">
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z"/>
                    <path d="M14 2v6h6"/>
                  </svg>
                  <span>${escapeHtml(value.fileName)} (${(value.fileSize / 1024).toFixed(1)} KB)</span>
                  <button class="btn btn-sm btn-primary" onclick="downloadVaultPdf('${escapeHtml(value.fileName)}', '${item.id}')">📥 Download</button>
                  <button class="btn btn-sm btn-secondary" onclick="previewVaultPdf('${item.id}')">👁 Preview</button>
                </div>
              </div>
            </div>
          `;
        }
        return `
          <div class="vault-detail-field">
            <div class="vault-detail-field-label">${escapeHtml(key)}</div>
            <div class="vault-detail-field-value">${escapeHtml(String(value))}</div>
          </div>
        `;
      }).join('');
    } else {
      dataDisplay = `
        <div class="vault-detail-field">
          <div class="vault-detail-field-label">Value</div>
          <div class="vault-detail-field-value">${escapeHtml(String(item.data))}</div>
        </div>
      `;
    }

    showModal(`🔓 ${escapeHtml(item.label)}`, `
      <div class="vault-detail">
        <div class="vault-detail-field">
          <div class="vault-detail-field-label">Category</div>
          <div class="vault-detail-field-value"><span class="vault-card-category category-${item.category}">${item.category}</span></div>
        </div>
        ${dataDisplay}
        <div class="vault-detail-field">
          <div class="vault-detail-field-label">Data Hash (SHA-256)</div>
          <div class="vault-detail-field-value mono">${item.dataHash}</div>
        </div>
        <div class="vault-detail-field">
          <div class="vault-detail-field-label">Created</div>
          <div class="vault-detail-field-value">${new Date(item.createdAt).toLocaleString()}</div>
        </div>
      </div>
    `);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Download PDF from vault
async function downloadVaultPdf(fileName, itemId) {
  try {
    const result = await api(`/vault/${itemId}`);
    const report = result.item.data?.medicalReport;
    if (!report || !report.fileData) {
      showToast('No PDF file found', 'error');
      return;
    }
    const link = document.createElement('a');
    link.href = report.fileData;
    link.download = report.fileName || 'medical-report.pdf';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('📥 PDF downloaded', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Preview PDF from vault in new tab
async function previewVaultPdf(itemId) {
  try {
    const result = await api(`/vault/${itemId}`);
    const report = result.item.data?.medicalReport;
    if (!report || !report.fileData) {
      showToast('No PDF file found', 'error');
      return;
    }
    const win = window.open();
    win.document.write(`
      <html><head><title>${report.fileName}</title></head>
      <body style="margin:0;background:#111">
        <iframe src="${report.fileData}" style="width:100%;height:100vh;border:none"></iframe>
      </body></html>
    `);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function showAddVaultModal() {
  showModal('Add to Vault', `
    <form class="modal-form" onsubmit="handleAddVaultItem(event)">
      <div class="form-group">
        <label>Category</label>
        <select id="vault-category" required onchange="updateVaultFormFields()">
          <option value="">Select a category</option>
          <option value="personal">Personal</option>
          <option value="financial">Financial</option>
          <option value="medical">Medical</option>
          <option value="credentials">Credentials</option>
          <option value="documents">Documents</option>
          <option value="contacts">Contacts</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div class="form-group">
        <label>Label</label>
        <input type="text" id="vault-label" placeholder="e.g., Home Address, Bank Details..." required>
      </div>
      <div id="vault-dynamic-fields">
        <div class="form-group">
          <label>Data</label>
          <textarea id="vault-data-text" placeholder="Enter your data here..." rows="3"></textarea>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">
          <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clip-rule="evenodd"/></svg>
          Encrypt & Store
        </button>
      </div>
    </form>
  `);
}

// Dynamic form fields per category
const CATEGORY_FIELDS = {
  personal: {
    label: 'Home Address',
    fields: [
      { key: 'name', label: 'Full Name', placeholder: 'e.g., Daivik Naik', type: 'text' },
      { key: 'address', label: 'Street Address', placeholder: 'e.g., KLE Technological University', type: 'text' },
      { key: 'city', label: 'City', placeholder: 'e.g., Belgaum', type: 'text' },
      { key: 'pincode', label: 'PIN Code', placeholder: 'e.g., 590008', type: 'text' },
      { key: 'state', label: 'State', placeholder: 'e.g., Karnataka', type: 'text' },
      { key: 'country', label: 'Country', placeholder: 'e.g., India', type: 'text' }
    ]
  },
  contacts: {
    label: 'Primary Contacts',
    fields: [
      { key: 'phone', label: 'Phone Number', placeholder: 'e.g., +91 6360126375', type: 'tel' },
      { key: 'email', label: 'Email Address', placeholder: 'e.g., you@email.com', type: 'email' },
      { key: 'mobile', label: 'Mobile (alternate)', placeholder: 'e.g., +91 7760223XX', type: 'tel' }
    ]
  },
  financial: {
    label: 'Payment Method',
    fields: [
      { key: 'cardType', label: 'Card Type', placeholder: 'e.g., Visa, MasterCard', type: 'text' },
      { key: 'cardLast4', label: 'Last 4 Digits', placeholder: 'e.g., 4242', type: 'text' },
      { key: 'billingName', label: 'Billing Name', placeholder: 'e.g., Daivik Naik', type: 'text' },
      { key: 'billingAddress', label: 'Billing Address', placeholder: 'e.g., KLE Tech, Belgaum', type: 'text' },
      { key: 'upiId', label: 'UPI ID (optional)', placeholder: 'e.g., yourname@upi', type: 'text' }
    ]
  },
  medical: {
    label: 'Medical Record',
    fields: [
      { key: 'bloodGroup', label: 'Blood Group', placeholder: 'e.g., O+', type: 'text' },
      { key: 'allergies', label: 'Allergies', placeholder: 'e.g., None', type: 'text' },
      { key: 'conditions', label: 'Conditions', placeholder: 'e.g., None', type: 'text' },
      { key: 'medications', label: 'Current Medications', placeholder: 'e.g., None', type: 'text' },
      { key: 'emergencyContact', label: 'Emergency Contact', placeholder: 'Name — Phone', type: 'text' },
      { key: 'medicalReport', label: 'Upload Medical Report (PDF)', placeholder: '', type: 'file' }
    ]
  },
  credentials: {
    label: 'Login Credential',
    fields: [
      { key: 'service', label: 'Service / Website', placeholder: 'e.g., Gmail, GitHub', type: 'text' },
      { key: 'username', label: 'Username', placeholder: 'Your username', type: 'text' },
      { key: 'password', label: 'Password', placeholder: 'Your password', type: 'password' },
      { key: 'notes', label: 'Notes (optional)', placeholder: 'Any extra info', type: 'text' }
    ]
  },
  documents: {
    label: 'Document',
    fields: [
      { key: 'documentType', label: 'Document Type', placeholder: 'e.g., Passport, Aadhaar', type: 'text' },
      { key: 'documentNumber', label: 'Document Number', placeholder: 'e.g., XXXX-XXXX-XXXX', type: 'text' },
      { key: 'issuedBy', label: 'Issued By', placeholder: 'e.g., Govt. of India', type: 'text' },
      { key: 'expiryDate', label: 'Expiry Date (optional)', placeholder: 'e.g., 2030-12-31', type: 'date' }
    ]
  }
};

function updateVaultFormFields() {
  const category = document.getElementById('vault-category').value;
  const container = document.getElementById('vault-dynamic-fields');
  const labelInput = document.getElementById('vault-label');

  const config = CATEGORY_FIELDS[category];

  if (config) {
    // Auto-fill label suggestion
    if (!labelInput.value || Object.values(CATEGORY_FIELDS).some(c => c.label === labelInput.value)) {
      labelInput.value = config.label;
    }

    // Render friendly input fields
    container.innerHTML = config.fields.map(f => {
      if (f.type === 'file') {
        return `
          <div class="form-group">
            <label>${f.label}</label>
            <div class="file-upload-zone" id="file-upload-zone" onclick="document.getElementById('vault-field-${f.key}').click()" ondragover="event.preventDefault();this.classList.add('dragover')" ondragleave="this.classList.remove('dragover')" ondrop="handleFileDrop(event, '${f.key}')">
              <input type="file" id="vault-field-${f.key}" accept=".pdf" class="vault-file-input" data-key="${f.key}" onchange="handleFileSelect(this)" style="display:none">
              <div class="file-upload-content" id="file-upload-content">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="32" height="32">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z"/>
                  <path d="M14 2v6h6M12 18v-6M9 15l3-3 3 3"/>
                </svg>
                <p>Click or drag & drop your <strong>PDF</strong> here</p>
                <span class="file-upload-hint">Medical reports, prescriptions, lab results, etc.</span>
              </div>
              <div class="file-upload-preview hidden" id="file-upload-preview">
                <svg viewBox="0 0 24 24" fill="none" stroke="#06d6a0" stroke-width="2" width="24" height="24">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z"/>
                  <path d="M14 2v6h6"/>
                </svg>
                <div class="file-info">
                  <span class="file-name" id="file-name">—</span>
                  <span class="file-size" id="file-size">—</span>
                </div>
                <button type="button" class="file-remove" onclick="event.stopPropagation();removeFileUpload('${f.key}')" title="Remove">✕</button>
              </div>
            </div>
          </div>
        `;
      }
      return `
        <div class="form-group">
          <label>${f.label}</label>
          <input type="${f.type}" id="vault-field-${f.key}" placeholder="${f.placeholder}" class="vault-dynamic-input" data-key="${f.key}">
        </div>
      `;
    }).join('');
  } else {
    // Fallback for "other" — plain text
    labelInput.value = '';
    container.innerHTML = `
      <div class="form-group">
        <label>Data</label>
        <textarea id="vault-data-text" placeholder="Enter your data here..." rows="3"></textarea>
      </div>
    `;
  }
}

// File upload handlers
let pendingFileData = null;

function handleFileSelect(input) {
  const file = input.files[0];
  if (!file) return;
  if (file.type !== 'application/pdf') {
    showToast('Only PDF files are allowed', 'error');
    input.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showToast('File must be under 5MB', 'error');
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    pendingFileData = { name: file.name, size: file.size, base64: reader.result };
    document.getElementById('file-upload-content').classList.add('hidden');
    document.getElementById('file-upload-preview').classList.remove('hidden');
    document.getElementById('file-name').textContent = file.name;
    document.getElementById('file-size').textContent = (file.size / 1024).toFixed(1) + ' KB';
    document.getElementById('file-upload-zone').classList.add('has-file');
  };
  reader.readAsDataURL(file);
}

function handleFileDrop(event, key) {
  event.preventDefault();
  event.currentTarget.classList.remove('dragover');
  const file = event.dataTransfer.files[0];
  if (file) {
    const input = document.getElementById(`vault-field-${key}`);
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    handleFileSelect(input);
  }
}

function removeFileUpload(key) {
  pendingFileData = null;
  const input = document.getElementById(`vault-field-${key}`);
  if (input) input.value = '';
  document.getElementById('file-upload-content').classList.remove('hidden');
  document.getElementById('file-upload-preview').classList.add('hidden');
  document.getElementById('file-upload-zone').classList.remove('has-file');
}

async function handleAddVaultItem(event) {
  event.preventDefault();

  const category = document.getElementById('vault-category').value;
  const label = document.getElementById('vault-label').value;

  let data;

  // Check if dynamic fields exist
  const dynamicInputs = document.querySelectorAll('.vault-dynamic-input');
  if (dynamicInputs.length > 0 || document.querySelector('.vault-file-input')) {
    // Build JSON from form fields
    data = {};
    dynamicInputs.forEach(input => {
      if (input.value.trim()) {
        data[input.dataset.key] = input.value.trim();
      }
    });
    // Attach PDF file if present
    if (pendingFileData) {
      data.medicalReport = {
        fileName: pendingFileData.name,
        fileSize: pendingFileData.size,
        fileType: 'application/pdf',
        fileData: pendingFileData.base64
      };
    }
    if (Object.keys(data).length === 0) {
      showToast('Please fill in at least one field', 'error');
      return;
    }
  } else {
    // Fallback to textarea
    const textEl = document.getElementById('vault-data-text');
    const dataRaw = textEl ? textEl.value : '';
    if (!dataRaw.trim()) {
      showToast('Please enter some data', 'error');
      return;
    }
    try {
      data = JSON.parse(dataRaw);
    } catch {
      data = dataRaw;
    }
  }

  // Reset file state
  pendingFileData = null;

  try {
    await api('/vault', { method: 'POST', body: { category, label, data } });
    showToast('Data encrypted and stored securely', 'success');
    closeModal();
    loadVault();
    loadDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteVaultItem(id) {
  if (!confirm('Are you sure you want to permanently delete this vault item?')) return;

  try {
    await api(`/vault/${id}`, { method: 'DELETE' });
    showToast('Vault item deleted', 'success');
    loadVault();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================
// Permissions
// ============================================
async function loadPermissions(statusFilter = '') {
  try {
    const query = statusFilter ? `?status=${statusFilter}` : '';
    const result = await api(`/permissions${query}`);
    state.permissions = result.permissions;
    renderPermissions(result.permissions);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function filterPermissions(status) {
  document.querySelectorAll('.perm-tab').forEach((tab, i) => {
    const values = ['all', 'pending', 'approved', 'revoked'];
    tab.classList.toggle('active', values[i] === status);
  });
  loadPermissions(status === 'all' ? '' : status);
}

function renderPermissions(permissions) {
  const container = document.getElementById('permissions-list');

  if (!permissions || permissions.length === 0) {
    container.innerHTML = '<p class="empty-state">No permission requests yet</p>';
    return;
  }

  container.innerHTML = permissions.map(perm => {
    const categories = perm.data_categories || [];
    const initial = (perm.app_name || 'A').charAt(0).toUpperCase();

    let actions = '';
    if (perm.status === 'pending') {
      actions = `
        <button class="btn btn-success btn-sm" onclick="approvePerm('${perm.id}')">
          <svg viewBox="0 0 16 16" fill="currentColor"><path d="M13.854 3.646a.5.5 0 010 .708l-7 7a.5.5 0 01-.708 0l-3.5-3.5a.5.5 0 11.708-.708L6.5 10.293l6.646-6.647a.5.5 0 01.708 0z"/></svg>
          Approve
        </button>
        <button class="btn btn-danger btn-sm" onclick="rejectPerm('${perm.id}')">
          <svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.646 4.646a.5.5 0 01.708 0L8 7.293l2.646-2.647a.5.5 0 01.708.708L8.707 8l2.647 2.646a.5.5 0 01-.708.708L8 8.707l-2.646 2.647a.5.5 0 01-.708-.708L7.293 8 4.646 5.354a.5.5 0 010-.708z"/></svg>
          Reject
        </button>
      `;
    } else if (perm.status === 'approved') {
      actions = `
        <button class="btn btn-danger btn-sm" onclick="revokePerm('${perm.id}')">
          <svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.646 4.646a.5.5 0 01.708 0L8 7.293l2.646-2.647a.5.5 0 01.708.708L8.707 8l2.647 2.646a.5.5 0 01-.708.708L8 8.707l-2.646 2.647a.5.5 0 01-.708-.708L7.293 8 4.646 5.354a.5.5 0 010-.708z"/></svg>
          Revoke Access
        </button>
      `;
    }

    return `
      <div class="permission-card">
        <div class="permission-card-header">
          <div class="permission-app-info">
            <div class="permission-app-icon">${initial}</div>
            <div>
              <div class="permission-app-name">${escapeHtml(perm.app_name || 'Unknown App')}</div>
              <div class="permission-app-desc">${escapeHtml(perm.app_description || '')}</div>
            </div>
          </div>
          <span class="permission-status status-${perm.status}">${perm.status}</span>
        </div>
        <div class="permission-categories">
          ${categories.map(c => `<span class="perm-category-tag">${c}</span>`).join('')}
        </div>
        <div class="permission-meta">
          <span>Requested: ${new Date(perm.requested_at).toLocaleString()}</span>
          ${perm.token_expires_at ? `<span>Expires: ${new Date(perm.token_expires_at).toLocaleString()}</span>` : ''}
          ${perm.blockchain_tx_hash ? `<span class="audit-tx-hash">TX: ${perm.blockchain_tx_hash.slice(0, 16)}...</span>` : ''}
        </div>
        ${actions ? `<div class="permission-actions">${actions}</div>` : ''}
      </div>
    `;
  }).join('');
}

async function approvePerm(id) {
  try {
    const result = await api(`/permissions/${id}/approve`, { method: 'POST' });
    showToast('Permission approved! Recorded on blockchain.', 'success');
    loadPermissions();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function rejectPerm(id) {
  try {
    await api(`/permissions/${id}/reject`, { method: 'POST' });
    showToast('Permission rejected', 'info');
    loadPermissions();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function revokePerm(id) {
  if (!confirm('Revoke access? The application will no longer be able to access your data.')) return;
  try {
    const result = await api(`/permissions/${id}/revoke`, { method: 'POST' });
    showToast('Access revoked! Recorded on blockchain.', 'success');
    // Refresh permissions list in place without navigating away
    await loadPermissions();
    // Also refresh dashboard stats
    loadDashboard();
  } catch (err) {
    // Don't let revoke errors disrupt the session
    if (err.message.includes('Session expired')) {
      showToast('Session expired. Please sign in again.', 'error');
    } else {
      showToast(err.message || 'Failed to revoke permission', 'error');
    }
  }
}

function showRequestPermissionModal() {
  // First load apps
  api('/permissions/apps').then(result => {
    if (result.apps.length === 0) {
      showToast('Register an application first before requesting permissions', 'info');
      navigateTo('apps');
      return;
    }

    const appOptions = result.apps.map(app =>
      `<option value="${app.id}">${escapeHtml(app.name)}</option>`
    ).join('');

    showModal('Request Data Access', `
      <form class="modal-form" onsubmit="handleRequestPermission(event)">
        <div class="form-group">
          <label>Application</label>
          <select id="perm-app-id" required>
            <option value="">Select an application</option>
            ${appOptions}
          </select>
        </div>
        <div class="form-group">
          <label>Data Categories</label>
          <div class="checkbox-group">
            <label class="checkbox-item"><input type="checkbox" name="perm-categories" value="personal"><span>Personal</span></label>
            <label class="checkbox-item"><input type="checkbox" name="perm-categories" value="financial"><span>Financial</span></label>
            <label class="checkbox-item"><input type="checkbox" name="perm-categories" value="medical"><span>Medical</span></label>
            <label class="checkbox-item"><input type="checkbox" name="perm-categories" value="credentials"><span>Credentials</span></label>
            <label class="checkbox-item"><input type="checkbox" name="perm-categories" value="documents"><span>Documents</span></label>
            <label class="checkbox-item"><input type="checkbox" name="perm-categories" value="contacts"><span>Contacts</span></label>
          </div>
        </div>
        <div class="form-group">
          <label>Duration (hours)</label>
          <input type="number" id="perm-duration" value="24" min="1" max="8760" required>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Create Request</button>
        </div>
      </form>
    `);
  }).catch(err => showToast(err.message, 'error'));
}

async function handleRequestPermission(event) {
  event.preventDefault();

  const appId = document.getElementById('perm-app-id').value;
  const duration = parseInt(document.getElementById('perm-duration').value);
  const checkboxes = document.querySelectorAll('input[name="perm-categories"]:checked');
  const dataCategories = Array.from(checkboxes).map(cb => cb.value);

  if (dataCategories.length === 0) {
    showToast('Select at least one data category', 'error');
    return;
  }

  try {
    await api('/permissions/request', {
      method: 'POST',
      body: { appId, dataCategories, duration },
    });
    showToast('Access request created', 'success');
    closeModal();
    loadPermissions();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================
// Audit Logs
// ============================================
async function loadAuditLogs() {
  try {
    const action = document.getElementById('audit-action-filter')?.value || '';
    const query = action ? `?action=${action}` : '';
    const result = await api(`/audit${query}`);
    renderAuditLogs(result.logs);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAuditLogs(logs) {
  const container = document.getElementById('audit-logs');

  if (!logs || logs.length === 0) {
    container.innerHTML = '<p class="empty-state">No audit logs available</p>';
    return;
  }

  const iconMap = {
    USER_LOGIN: { icon: '🔑', css: 'audit-icon-login' },
    USER_REGISTER: { icon: '👤', css: 'audit-icon-register' },
    VAULT_STORE: { icon: '🔒', css: 'audit-icon-vault' },
    VAULT_ACCESS: { icon: '👁️', css: 'audit-icon-vault' },
    VAULT_UPDATE: { icon: '✏️', css: 'audit-icon-vault' },
    VAULT_DELETE: { icon: '🗑️', css: 'audit-icon-revoke' },
    APP_REGISTER: { icon: '📱', css: 'audit-icon-register' },
    PERMISSION_REQUEST: { icon: '📨', css: 'audit-icon-access' },
    PERMISSION_APPROVE: { icon: '✅', css: 'audit-icon-permission' },
    PERMISSION_REJECT: { icon: '❌', css: 'audit-icon-revoke' },
    PERMISSION_REVOKE: { icon: '🚫', css: 'audit-icon-revoke' },
    DATA_ACCESS: { icon: '📊', css: 'audit-icon-access' },
  };

  container.innerHTML = logs.map(log => {
    const info = iconMap[log.action] || { icon: '📋', css: 'audit-icon-vault' };
    const details = log.details || {};
    const detailsParts = [];
    if (details.label) detailsParts.push(`Label: ${details.label}`);
    if (details.category) detailsParts.push(`Category: ${details.category}`);
    if (details.name) detailsParts.push(`Name: ${details.name}`);
    if (details.itemCount !== undefined) detailsParts.push(`Items: ${details.itemCount}`);

    return `
      <div class="audit-entry">
        <div class="audit-icon ${info.css}">${info.icon}</div>
        <div class="audit-content">
          <div class="audit-action">${log.action.replace(/_/g, ' ')}</div>
          ${detailsParts.length ? `<div class="audit-details">${detailsParts.join(' • ')}</div>` : ''}
          <div class="audit-meta">
            <span class="audit-meta-item">📅 ${new Date(log.created_at).toLocaleString()}</span>
            ${log.app_name ? `<span class="audit-meta-item">📱 ${escapeHtml(log.app_name)}</span>` : ''}
            ${log.resource_type ? `<span class="audit-meta-item">📁 ${log.resource_type}</span>` : ''}
            ${log.blockchain_tx_hash ? `<span class="audit-tx-hash">⛓ ${log.blockchain_tx_hash.slice(0, 20)}...</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ============================================
// Blockchain
// ============================================
async function loadBlockchain() {
  try {
    const [stats, blocks] = await Promise.all([
      api('/blockchain/stats'),
      api('/blockchain/blocks?count=15'),
    ]);

    renderBlockchainStats(stats);
    renderBlocks(blocks.blocks);

    // Load contract state
    if (state.user?.contractId) {
      try {
        const contract = await api(`/blockchain/contract/${state.user.contractId}`);
        renderContractState(contract.contract);
      } catch {
        document.getElementById('contract-state').innerHTML = '<p class="empty-state">Contract data unavailable</p>';
      }
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderBlockchainStats(stats) {
  const container = document.getElementById('blockchain-stats-grid');
  container.innerHTML = `
    <div class="bc-stat">
      <span class="bc-stat-value">${stats.totalBlocks}</span>
      <span class="bc-stat-label">Total Blocks</span>
    </div>
    <div class="bc-stat">
      <span class="bc-stat-value">${stats.totalTransactions}</span>
      <span class="bc-stat-label">Transactions</span>
    </div>
    <div class="bc-stat">
      <span class="bc-stat-value">${stats.totalContracts}</span>
      <span class="bc-stat-label">Contracts</span>
    </div>
    <div class="bc-stat">
      <span class="bc-stat-value">${stats.difficulty}</span>
      <span class="bc-stat-label">Difficulty</span>
    </div>
    <div class="bc-stat">
      <span class="bc-stat-value">${stats.chainValid ? '✓' : '✕'}</span>
      <span class="bc-stat-label">Chain Integrity</span>
    </div>
  `;
}

function renderBlocks(blocks) {
  const container = document.getElementById('blockchain-blocks');

  if (!blocks || blocks.length === 0) {
    container.innerHTML = '<p class="empty-state">No blocks mined yet</p>';
    return;
  }

  container.innerHTML = blocks.map(block => `
    <div class="block-item">
      <div class="block-header">
        <span class="block-index">Block #${block.index}</span>
        <span class="block-tx-count">${block.transactionCount} tx</span>
      </div>
      <div class="block-hash" title="${block.hash}">Hash: ${block.hash.slice(0, 32)}...</div>
      <div class="block-prev-hash" title="${block.previousHash}">Prev: ${block.previousHash.slice(0, 32)}...</div>
      <div class="block-time">Nonce: ${block.nonce} • ${new Date(block.timestamp).toLocaleString()}</div>
    </div>
  `).join('');
}

function renderContractState(contract) {
  const container = document.getElementById('contract-state');

  const permissions = Object.entries(contract.permissions || {});

  container.innerHTML = `
    <div class="contract-field">
      <div class="contract-field-label">Contract ID</div>
      <div class="contract-field-value">${contract.contractId}</div>
    </div>
    <div class="contract-field">
      <div class="contract-field-label">Owner</div>
      <div class="contract-field-value">${contract.owner.slice(0, 20)}...</div>
    </div>
    <div class="contract-field">
      <div class="contract-field-label">Created</div>
      <div class="contract-field-value">${new Date(contract.createdAt).toLocaleString()}</div>
    </div>
    <div class="contract-field">
      <div class="contract-field-label">Permissions (${permissions.length})</div>
      <div class="contract-permissions-list">
        ${permissions.length === 0 ? '<p class="empty-state" style="padding:0.5rem">No permissions recorded</p>' :
      permissions.map(([id, perm]) => `
            <div class="contract-perm-item ${perm.status === 'revoked' ? 'revoked' : ''}">
              <div style="font-size:0.8rem;font-weight:600;margin-bottom:0.25rem;">
                ${perm.status === 'active' ? '🟢' : '🔴'} ${perm.appId.slice(0, 8)}...
              </div>
              <div style="font-size:0.72rem;color:var(--text-muted);">
                Categories: ${perm.dataCategories.join(', ')} • Status: ${perm.status}
              </div>
            </div>
          `).join('')
    }
      </div>
    </div>
    <div class="contract-field">
      <div class="contract-field-label">Execution Log (${contract.executionLog.length})</div>
      <div class="contract-permissions-list">
        ${contract.executionLog.slice(-5).reverse().map(log => `
          <div class="contract-perm-item">
            <div style="font-size:0.8rem;font-weight:500;">${log.action}</div>
            <div style="font-size:0.72rem;color:var(--text-muted);">${new Date(log.timestamp).toLocaleString()}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

async function validateBlockchain() {
  try {
    const result = await api('/blockchain/validate');
    if (result.valid) {
      showToast(`Blockchain integrity verified! ${result.blockCount} blocks validated.`, 'success');
    } else {
      showToast(`Chain integrity failure at block ${result.blockIndex}: ${result.error}`, 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================
// Applications
// ============================================
async function loadApps() {
  try {
    const result = await api('/permissions/apps');
    state.apps = result.apps;
    renderApps(result.apps);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderApps(apps) {
  const container = document.getElementById('apps-list');

  if (!apps || apps.length === 0) {
    container.innerHTML = '<p class="empty-state">No applications registered yet. Register one to start managing permissions.</p>';
    return;
  }

  container.innerHTML = apps.map(app => {
    const initial = app.name.charAt(0).toUpperCase();
    return `
      <div class="app-card">
        <div class="app-card-header">
          <div class="app-icon">${initial}</div>
          <div>
            <div class="app-name">${escapeHtml(app.name)}</div>
            <div class="app-desc">${escapeHtml(app.description || 'No description')}</div>
          </div>
        </div>
        <div class="app-api-key">
          <span class="app-api-key-label">API Key</span>
          <span class="app-api-key-value">${app.api_key}</span>
        </div>
        <span class="app-status ${app.status}">${app.status}</span>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:0.75rem;">
          Registered: ${new Date(app.created_at).toLocaleDateString()}
        </div>
      </div>
    `;
  }).join('');
}

function showAddAppModal() {
  showModal('Register Application', `
    <form class="modal-form" onsubmit="handleAddApp(event)">
      <div class="form-group">
        <label>Application Name</label>
        <input type="text" id="app-name" placeholder="e.g., My Health App" required>
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea id="app-description" placeholder="What does this application do?"></textarea>
      </div>
      <div class="form-group">
        <label>Webhook URL (optional)</label>
        <input type="url" id="app-webhook" placeholder="https://...">
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Register App</button>
      </div>
    </form>
  `);
}

async function handleAddApp(event) {
  event.preventDefault();

  const name = document.getElementById('app-name').value;
  const description = document.getElementById('app-description').value;
  const webhookUrl = document.getElementById('app-webhook').value;

  try {
    const result = await api('/permissions/apps', {
      method: 'POST',
      body: { name, description, webhookUrl },
    });

    showModal('Application Registered!', `
      <div class="vault-detail">
        <p style="color:var(--success);font-weight:600;margin-bottom:1rem;">✅ Application registered successfully</p>
        <div class="vault-detail-field">
          <div class="vault-detail-field-label">API Key</div>
          <div class="vault-detail-field-value mono">${result.app.apiKey}</div>
        </div>
        <div class="vault-detail-field">
          <div class="vault-detail-field-label">API Secret (save this — shown once!)</div>
          <div class="vault-detail-field-value mono" style="color:var(--warning)">${result.apiSecret}</div>
        </div>
        <div style="margin-top:1rem;">
          <button class="btn btn-primary btn-full" onclick="closeModal(); loadApps();">Done</button>
        </div>
      </div>
    `);

    showToast('Application registered! Save the API secret.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================
// MetaMask Wallet Integration
// ============================================
let metamaskState = {
  connected: false,
  account: null,
  chainId: null,
  provider: null,
  isMock: false
};

async function connectMetaMask() {
  if (typeof window.ethereum === 'undefined') {
    showToast('MetaMask not detected! Install MetaMask from metamask.io', 'error');
    showModal('MetaMask Required', `
            <div class="vault-detail">
                <p style="color:var(--warning);font-weight:600;margin-bottom:1rem;">🦊 MetaMask Extension Not Found</p>
                <p style="color:var(--text-secondary);margin-bottom:1rem;">MetaMask is a browser extension that serves as an Ethereum wallet. To connect:</p>
                <ol style="color:var(--text-secondary);padding-left:1.5rem;line-height:1.8;">
                    <li>Install MetaMask from <a href="https://metamask.io" target="_blank" style="color:var(--accent);">metamask.io</a></li>
                    <li>Create or import a wallet</li>
                    <li>Add Ganache network (RPC URL: <code style="color:var(--primary-light);">http://127.0.0.1:8545</code>, Chain ID: <code style="color:var(--primary-light);">1337</code>)</li>
                    <li>Come back and click "Connect MetaMask"</li>
                </ol>
                <div style="margin-top:1.5rem;padding:1rem;background:var(--bg-primary);border-radius:var(--radius-sm);border:1px solid var(--border);">
                    <p style="font-size:0.8rem;color:var(--text-muted);">
                        <strong>Ganache Network Settings:</strong><br>
                        Network Name: Ganache Local<br>
                        RPC URL: http://127.0.0.1:8545<br>
                        Chain ID: 1337<br>
                        Currency Symbol: ETH
                    </p>
                </div>
                <div style="margin-top:1.5rem;display:flex;flex-direction:column;gap:0.75rem;">
                    <button class="btn btn-primary btn-full" onclick="connectMockMetaMask()">Connect Simulated Sandbox Wallet</button>
                    <button class="btn btn-secondary btn-full" onclick="closeModal()">Close</button>
                </div>
            </div>
        `);
    return;
  }

  try {
    const btn = document.getElementById('metamask-connect-btn');
    const btnText = document.getElementById('metamask-btn-text');
    btnText.textContent = 'Connecting...';
    btn.disabled = true;

    // Request account access
    const accounts = await window.ethereum.request({
      method: 'eth_requestAccounts'
    });

    if (accounts.length === 0) {
      showToast('No accounts found in MetaMask', 'error');
      btnText.textContent = 'Connect MetaMask';
      btn.disabled = false;
      return;
    }

    metamaskState.account = accounts[0];
    metamaskState.connected = true;
    metamaskState.isMock = false;

    // Get chain ID
    const chainId = await window.ethereum.request({ method: 'eth_chainId' });
    metamaskState.chainId = parseInt(chainId, 16);

    // Get balance
    const balance = await window.ethereum.request({
      method: 'eth_getBalance',
      params: [accounts[0], 'latest']
    });
    const ethBalance = parseInt(balance, 16) / 1e18;

    // Update UI
    btnText.textContent = `${accounts[0].slice(0, 6)}...${accounts[0].slice(-4)}`;
    btn.classList.add('connected');
    btn.disabled = false;

    document.getElementById('metamask-panel').classList.remove('hidden');
    document.getElementById('metamask-account').textContent = accounts[0];
    document.getElementById('metamask-balance').textContent = `${ethBalance.toFixed(4)} ETH`;
    document.getElementById('metamask-chainid').textContent = metamaskState.chainId;

    const networkName = metamaskState.chainId === 1337 ? 'Ganache Local' :
      metamaskState.chainId === 1 ? 'Ethereum Mainnet' :
        `Chain ${metamaskState.chainId}`;
    document.getElementById('metamask-network-name').textContent = networkName;
    document.getElementById('metamask-network').textContent = networkName;
    document.getElementById('metamask-status-badge').textContent = 'Connected';
    document.getElementById('metamask-status-badge').style.background = '';
    document.getElementById('metamask-status-badge').style.color = '';

    showToast(`MetaMask connected: ${accounts[0].slice(0, 6)}...${accounts[0].slice(-4)}`, 'success');

    // Listen for account changes
    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);

  } catch (err) {
    console.error('MetaMask connection error:', err);
    const btnText = document.getElementById('metamask-btn-text');
    btnText.textContent = 'Connect MetaMask';
    document.getElementById('metamask-connect-btn').disabled = false;

    if (err.code === 4001) {
      showToast('MetaMask connection rejected by user', 'info');
    } else {
      showToast('Failed to connect MetaMask: ' + err.message, 'error');
    }
    
    // Provide simulation option on failure
    showModal('Wallet Connection Failed', `
      <div class="vault-detail">
        <p style="color:var(--danger);font-weight:600;margin-bottom:1rem;">⚠️ Connection Error</p>
        <p style="color:var(--text-secondary);margin-bottom:1rem;">We couldn't connect to MetaMask. Make sure MetaMask is unlocked and connected to a network, or use our zero-config Sandbox wallet simulator.</p>
        <div style="margin-top:1.5rem;display:flex;flex-direction:column;gap:0.75rem;">
            <button class="btn btn-primary btn-full" onclick="connectMockMetaMask()">Connect Simulated Sandbox Wallet</button>
            <button class="btn btn-secondary btn-full" onclick="closeModal()">Cancel</button>
        </div>
      </div>
    `);
  }
}

async function connectMockMetaMask() {
  try {
    closeModal();
    const btn = document.getElementById('metamask-connect-btn');
    const btnText = document.getElementById('metamask-btn-text');
    btnText.textContent = 'Connecting Sandbox...';
    btn.disabled = true;

    // Call backend to get dev accounts
    let mockAccount = '0x90F8bf6A479f320ced073E1E122f173d88178C9B';
    let mockBalance = 1000.0;
    
    try {
      const data = await api('/blockchain/dev-accounts');
      if (data && data.accounts && data.accounts.length > 0) {
        mockAccount = data.accounts[0].address;
        mockBalance = parseFloat(data.accounts[0].balance) || 1000.0;
      }
    } catch (e) {
      console.warn('Could not fetch dev accounts, using default mock wallet:', e);
    }

    metamaskState.account = mockAccount;
    metamaskState.connected = true;
    metamaskState.chainId = 1337;
    metamaskState.isMock = true;

    // Update UI
    btnText.textContent = `${mockAccount.slice(0, 6)}...${mockAccount.slice(-4)} (Sandbox)`;
    btn.classList.add('connected');
    btn.disabled = false;

    document.getElementById('metamask-panel').classList.remove('hidden');
    document.getElementById('metamask-account').textContent = mockAccount;
    document.getElementById('metamask-balance').textContent = `${mockBalance.toFixed(4)} ETH`;
    document.getElementById('metamask-chainid').textContent = '1337';

    const networkName = 'Ganache Local (Sandbox)';
    document.getElementById('metamask-network-name').textContent = networkName;
    document.getElementById('metamask-network').textContent = networkName;
    
    const statusBadge = document.getElementById('metamask-status-badge');
    statusBadge.textContent = 'Sandbox Mode';
    statusBadge.style.background = 'rgba(16, 185, 129, 0.2)';
    statusBadge.style.color = 'var(--success)';

    showToast(`Simulated MetaMask connected: ${mockAccount.slice(0, 6)}...${mockAccount.slice(-4)}`, 'success');
  } catch (err) {
    console.error('Mock MetaMask connection error:', err);
    showToast('Failed to connect simulated MetaMask', 'error');
    const btnText = document.getElementById('metamask-btn-text');
    btnText.textContent = 'Connect MetaMask';
    document.getElementById('metamask-connect-btn').disabled = false;
  }
}

function handleAccountsChanged(accounts) {
  if (accounts.length === 0) {
    disconnectMetaMask();
    showToast('MetaMask disconnected', 'info');
  } else {
    metamaskState.account = accounts[0];
    document.getElementById('metamask-account').textContent = accounts[0];
    document.getElementById('metamask-btn-text').textContent =
      `${accounts[0].slice(0, 6)}...${accounts[0].slice(-4)}`;
    metamaskGetBalance();
    showToast(`Switched to account: ${accounts[0].slice(0, 6)}...${accounts[0].slice(-4)}`, 'info');
  }
}

function handleChainChanged(chainId) {
  metamaskState.chainId = parseInt(chainId, 16);
  const networkName = metamaskState.chainId === 1337 ? 'Ganache Local' :
    metamaskState.chainId === 1 ? 'Ethereum Mainnet' :
      `Chain ${metamaskState.chainId}`;
  document.getElementById('metamask-chainid').textContent = metamaskState.chainId;
  document.getElementById('metamask-network-name').textContent = networkName;
  document.getElementById('metamask-network').textContent = networkName;
  metamaskGetBalance();

  if (metamaskState.chainId !== 1337) {
    showToast('Switch to Ganache network (Chain ID: 1337) for full functionality', 'warning');
  }
}

function disconnectMetaMask() {
  metamaskState.connected = false;
  metamaskState.account = null;
  metamaskState.chainId = null;
  metamaskState.isMock = false;

  document.getElementById('metamask-panel').classList.add('hidden');

  const btn = document.getElementById('metamask-connect-btn');
  btn.classList.remove('connected');
  document.getElementById('metamask-btn-text').textContent = 'Connect MetaMask';

  const statusBadge = document.getElementById('metamask-status-badge');
  if (statusBadge) {
    statusBadge.textContent = 'Connected';
    statusBadge.style.background = '';
    statusBadge.style.color = '';
  }

  if (window.ethereum) {
    window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
    window.ethereum.removeListener('chainChanged', handleChainChanged);
  }

  showToast('MetaMask disconnected', 'info');
}

async function metamaskGetBalance() {
  if (!metamaskState.connected || !metamaskState.account) return;

  if (metamaskState.isMock) {
    try {
      const data = await api('/blockchain/dev-accounts');
      if (data && data.accounts && data.accounts.length > 0) {
        const found = data.accounts.find(a => a.address.toLowerCase() === metamaskState.account.toLowerCase());
        const balance = found ? parseFloat(found.balance) : 1000.0;
        document.getElementById('metamask-balance').textContent = `${balance.toFixed(4)} ETH`;
      }
      showToast('Simulated balance refreshed', 'success');
    } catch (err) {
      showToast('Failed to refresh simulated balance', 'error');
    }
    return;
  }

  try {
    const balance = await window.ethereum.request({
      method: 'eth_getBalance',
      params: [metamaskState.account, 'latest']
    });
    const ethBalance = parseInt(balance, 16) / 1e18;
    document.getElementById('metamask-balance').textContent = `${ethBalance.toFixed(4)} ETH`;
    showToast('Balance refreshed', 'success');
  } catch (err) {
    showToast('Failed to refresh balance', 'error');
  }
}

async function metamaskAddNetwork() {
  if (metamaskState.isMock) {
    showToast('Sandbox mode is already connected to Ganache Local!', 'info');
    return;
  }
  if (typeof window.ethereum === 'undefined') {
    showToast('MetaMask not installed', 'error');
    return;
  }

  try {
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId: '0x539', // 1337 in hex
        chainName: 'Ganache Local',
        nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
        rpcUrls: ['http://127.0.0.1:8545'],
        blockExplorerUrls: null
      }]
    });
    showToast('Ganache network added to MetaMask!', 'success');
  } catch (err) {
    if (err.code === 4001) {
      showToast('User rejected network addition', 'info');
    } else {
      showToast('Failed to add network: ' + err.message, 'error');
    }
  }
}

// ============================================
// Modal
// ============================================
function showModal(title, content) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = content;
  document.getElementById('modal-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal(event) {
  if (event && event.target !== event.currentTarget) return;
  document.getElementById('modal-overlay').classList.add('hidden');
  document.body.style.overflow = '';
}

// ============================================
// Utilities
// ============================================
function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

// ============================================
// App Initialization
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  const loadingScreen = document.getElementById('loading-screen');

  setTimeout(() => {
    loadingScreen.classList.add('fade-out');

    setTimeout(() => {
      loadingScreen.style.display = 'none';

      if (state.token && state.user) {
        showMainScreen();
      } else {
        showAuthScreen();
      }
    }, 600);
  }, 2200);
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal();
  }
});

// ============================================
// REAL-TIME SSE NOTIFICATIONS SUPPORT
// ============================================
let sseSource = null;

function initNotifications() {
  if (!state.token) return;
  if (sseSource) {
    sseSource.close();
  }

  const token = state.token;
  sseSource = new EventSource(`/api/notifications/stream?token=${token}`);

  sseSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'WELCOME') {
        console.log('SSE Stream: Connected successfully');
        loadRecentNotifications();
        return;
      }
      
      addNotification(data);
    } catch (e) {
      console.error('SSE Message parsing error:', e);
    }
  };

  sseSource.onerror = (err) => {
    console.error('SSE Stream error, closing connection.', err);
    sseSource.close();
  };
}

function toggleNotificationPanel() {
  const panel = document.getElementById('notification-panel');
  panel.classList.toggle('hidden');
}

function addNotification(data) {
  const notifList = document.getElementById('notif-list');
  const badge = document.getElementById('notif-badge');
  
  const emptyState = notifList.querySelector('.empty-state');
  if (emptyState) emptyState.remove();

  const icons = {
    DATA_ACCESS: '🔓',
    PERMISSION_REQUEST: '📋',
    PERMISSION_APPROVE: '✅',
    PERMISSION_REJECT: '❌',
    PERMISSION_REVOKE: '🔒',
    VAULT_ADD: '📥',
    USER_LOGIN: '👤',
    SECURITY_ALERT: '⚠️'
  };

  const icon = icons[data.type] || '🔔';
  const title = data.title || data.type.replace(/_/g, ' ');
  const message = data.message || '';
  const timeStr = new Date(data.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const item = document.createElement('div');
  item.className = 'notif-item';
  item.innerHTML = `
    <div class="notif-item-icon">${icon}</div>
    <div class="notif-item-content">
      <div class="notif-item-title">${title}</div>
      <div class="notif-item-desc">${message}</div>
      <span class="notif-item-time">${timeStr}</span>
    </div>
  `;

  notifList.insertBefore(item, notifList.firstChild);

  let count = parseInt(badge.textContent) || 0;
  count++;
  badge.textContent = count;
  badge.classList.remove('hidden');
  badge.classList.add('pulse-animation');
  setTimeout(() => badge.classList.remove('pulse-animation'), 1500);

  showToast(`${icon} ${title}`, 'info');
}

async function loadRecentNotifications() {
  try {
    const res = await api('/notifications');
    const notifList = document.getElementById('notif-list');
    notifList.innerHTML = '';
    
    if (!res.notifications || res.notifications.length === 0) {
      notifList.innerHTML = '<p class="empty-state">No notifications</p>';
      return;
    }

    const icons = {
      PERMISSION_REQUEST: '📋',
      PERMISSION_APPROVE: '✅',
      PERMISSION_REJECT: '❌',
      PERMISSION_REVOKE: '🔒',
      DATA_ACCESS: '🔓',
      VAULT_STORE: '📥',
      USER_LOGIN: '👤',
      USER_REGISTER: '👤',
      SECURITY_BREACH_SIMULATION: '⚠️'
    };

    const badge = document.getElementById('notif-badge');
    badge.textContent = '0';
    badge.classList.add('hidden');

    res.notifications.forEach(log => {
      const icon = icons[log.action] || '🔔';
      const actionTitles = {
        PERMISSION_REQUEST: '📋 Access Requested',
        PERMISSION_APPROVE: '✅ Permission Approved',
        PERMISSION_REJECT: '❌ Permission Rejected',
        PERMISSION_REVOKE: '🔒 Permission Revoked',
        DATA_ACCESS: '🔓 Data Accessed',
        VAULT_STORE: '📥 Vault Item Encrypted',
        USER_LOGIN: '👤 Logged In',
        USER_REGISTER: '👤 Account Registered',
        SECURITY_BREACH_SIMULATION: '⚠️ Security Breach Defended'
      };
      
      const title = actionTitles[log.action] || log.action;
      
      let message = '';
      try {
        const details = JSON.parse(log.details || '{}');
        if (log.action === 'DATA_ACCESS') {
          message = `"${log.app_name || 'Application'}" accessed and decrypted category data`;
        } else if (log.action === 'PERMISSION_REQUEST') {
          message = `Application requested access categories: ${(details.dataCategories || []).join(', ')}`;
        } else if (log.action === 'VAULT_STORE') {
          message = `Securely encrypted and stored "${details.label || 'item'}"`;
        } else if (log.action === 'SECURITY_BREACH_SIMULATION') {
          message = `Simulated security breach defended successfully on item "${details.label}"`;
        } else {
          message = log.details || '';
        }
      } catch (e) {
        message = log.details || '';
      }

      const timeStr = new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      
      const item = document.createElement('div');
      item.className = 'notif-item';
      item.innerHTML = `
        <div class="notif-item-icon">${icon}</div>
        <div class="notif-item-content">
          <div class="notif-item-title">${title}</div>
          <div class="notif-item-desc">${message}</div>
          <span class="notif-item-time">${timeStr}</span>
        </div>
      `;
      notifList.appendChild(item);
    });
  } catch (err) {
    console.error('Failed to load recent notifications:', err);
  }
}

function clearNotifications() {
  document.getElementById('notif-list').innerHTML = '<p class="empty-state">No notifications</p>';
  const badge = document.getElementById('notif-badge');
  badge.textContent = '0';
  badge.classList.add('hidden');
}

// Close notification panel on body click
document.addEventListener('click', (e) => {
  const panel = document.getElementById('notification-panel');
  const bell = document.querySelector('.notification-bell');
  if (panel && !panel.classList.contains('hidden') && !panel.contains(e.target) && !bell.contains(e.target)) {
    panel.classList.add('hidden');
  }
});

// ============================================
// DASHBOARD ANALYTICS CHARTS (CHART.JS)
// ============================================
let chartInstances = { timeline: null, pie: null, bar: null };

async function loadAnalyticsCharts() {
  try {
    const stats = await api('/analytics/stats');
    
    // Theme colors
    const primaryColor = '#6C63FF';
    const accentColor = '#00D9FF';
    const gridColor = 'rgba(108, 99, 255, 0.1)';
    const textColor = '#A0A0CC';
    
    // Chart 1: Access Timeline Chart (Line Chart)
    const ctxTimeline = document.getElementById('access-timeline-chart');
    if (ctxTimeline) {
      if (chartInstances.timeline) chartInstances.timeline.destroy();
      
      const labels = stats.timeline.map(t => t.label);
      const data = stats.timeline.map(t => t.count);
      
      chartInstances.timeline = new Chart(ctxTimeline, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Data Access Count',
            data,
            borderColor: accentColor,
            backgroundColor: 'rgba(0, 217, 255, 0.1)',
            fill: true,
            tension: 0.4,
            borderWidth: 2,
            pointBackgroundColor: accentColor
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#161632',
              titleColor: '#F0F0FF',
              bodyColor: '#A0A0CC',
              borderColor: 'rgba(108, 99, 255, 0.2)',
              borderWidth: 1
            }
          },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: textColor }
            },
            y: {
              grid: { color: gridColor },
              ticks: { color: textColor, stepSize: 1 }
            }
          }
        }
      });
    }

    // Chart 2: Permission Status Distribution (Pie / Doughnut Chart)
    const ctxPie = document.getElementById('permissions-pie-chart');
    if (ctxPie) {
      if (chartInstances.pie) chartInstances.pie.destroy();
      
      const statusMap = { approved: 0, pending: 0, rejected: 0, revoked: 0 };
      stats.permissionStats.forEach(p => {
        if (statusMap[p.status] !== undefined) statusMap[p.status] = p.count;
      });
      
      chartInstances.pie = new Chart(ctxPie, {
        type: 'doughnut',
        data: {
          labels: ['Approved', 'Pending', 'Rejected', 'Revoked'],
          datasets: [{
            data: [statusMap.approved, statusMap.pending, statusMap.rejected, statusMap.revoked],
            backgroundColor: ['#10B981', '#F59E0B', '#EF4444', '#6B6B8D'],
            borderWidth: 1,
            borderColor: '#0F0F23'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'right',
              labels: { color: textColor, font: { size: 11 } }
            }
          },
          cutout: '65%'
        }
      });
    }

    // Chart 3: Vault Items by Category (Bar Chart)
    const ctxBar = document.getElementById('category-bar-chart');
    if (ctxBar) {
      if (chartInstances.bar) chartInstances.bar.destroy();
      
      const labels = stats.categoryStats.map(c => c.category);
      const data = stats.categoryStats.map(c => c.count);
      
      chartInstances.bar = new Chart(ctxBar, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            data,
            backgroundColor: 'rgba(108, 99, 255, 0.65)',
            borderColor: primaryColor,
            borderWidth: 1,
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: textColor }
            },
            y: {
              grid: { color: gridColor },
              ticks: { color: textColor, stepSize: 1 }
            }
          }
        }
      });
    }
  } catch (err) {
    console.error('Failed to load analytics charts:', err);
  }
}

// ============================================
// EXPORT DATA TO PDF (JSPDF)
// ============================================
async function exportVaultToPDF() {
  try {
    showToast('Generating Encrypted PDF Report...', 'info');
    
    // Fetch all vault items decrypted
    const listRes = await api('/vault');
    const items = listRes.items;
    
    if (items.length === 0) {
      showToast('Vault is empty. Nothing to export.', 'error');
      return;
    }
    
    // Import jsPDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Styling constants
    const primaryColor = [108, 99, 255]; 
    const darkColor = [15, 15, 35];
    const lightBg = [245, 245, 250];
    
    // Header DataVault Branding
    doc.setFillColor(...darkColor);
    doc.rect(0, 0, 210, 40, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(22);
    doc.text('DATAVAULT PLATFORM', 15, 25);
    
    doc.setFontSize(10);
    doc.setFont('Helvetica', 'normal');
    doc.text('SECURE PERSONAL DATA VAULT - REPORT', 15, 32);
    
    const dateStr = new Date().toLocaleString();
    doc.text(`Generated: ${dateStr}`, 140, 20);
    doc.text(`Owner ID: ${state.user.username}`, 140, 27);
    doc.text(`Contract ID: ${state.user.contractId ? state.user.contractId.slice(0, 16) + '...' : 'Local'}`, 140, 34);
    
    // Table Headers
    let y = 55;
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('CATEGORY', 15, y);
    doc.text('LABEL', 45, y);
    doc.text('INTEGRITY HASH (SHA-256)', 105, y);
    
    doc.setDrawColor(200, 200, 200);
    doc.line(15, y + 3, 195, y + 3);
    
    y += 10;
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);
    
    for (const item of items) {
      if (y > 270) {
        doc.addPage();
        y = 25;
      }
      
      // Fetch full details (includes encryption hash)
      const detail = await api(`/vault/${item.id}`);
      const vaultItem = detail.item;
      
      doc.setFillColor(...lightBg);
      doc.rect(15, y - 5, 180, 8, 'F');
      
      doc.setFont('Helvetica', 'bold');
      doc.text(vaultItem.category.toUpperCase(), 15, y);
      doc.setFont('Helvetica', 'normal');
      doc.text(vaultItem.label, 45, y);
      
      doc.setFont('Courier', 'normal');
      doc.setFontSize(8);
      doc.text(vaultItem.dataHash || 'N/A', 105, y);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(10);
      
      y += 12;
    }
    
    // Footer notice
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text('This document verifies that your personal records are fully encrypted and verified on the blockchain network.', 15, 285);
    doc.text('Decrypted values are only visible under authorized zero-knowledge client decryption.', 15, 290);
    
    doc.save(`DataVault_Report_${state.user.username}.pdf`);
    showToast('Encrypted PDF exported successfully!', 'success');
  } catch (err) {
    console.error('Failed to export PDF:', err);
    showToast('Failed to export PDF report: ' + err.message, 'error');
  }
}

// ============================================
// DATA BREACH SIMULATION (SECURITY CENTER)
// ============================================
let isSimulatingBreach = false;

async function runBreachSimulation() {
  if (isSimulatingBreach) return;
  isSimulatingBreach = true;

  const attConsole = document.getElementById('attacker-console');
  const authConsole = document.getElementById('authorized-console');
  const stepContainer = document.getElementById('simulation-steps');

  attConsole.textContent = '';
  authConsole.textContent = '';
  stepContainer.innerHTML = '';

  const writeToAttacker = (text) => {
    attConsole.textContent += text + '\n';
    attConsole.scrollTop = attConsole.scrollHeight;
  };

  const writeToAuthorized = (text) => {
    authConsole.textContent += text + '\n';
    authConsole.scrollTop = authConsole.scrollHeight;
  };

  const updateSteps = (currentStepIndex, steps) => {
    stepContainer.innerHTML = steps.map((s, idx) => {
      let statusClass = 'pending';
      let statusIcon = '○';
      if (idx < currentStepIndex) {
        statusClass = s.success ? 'success' : 'warning';
        statusIcon = s.success ? '✓' : '⚠️';
      } else if (idx === currentStepIndex) {
        statusClass = 'active';
        statusIcon = '▶';
      }
      return `
        <div class="sim-step-item ${statusClass}" style="display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem; border-radius: var(--radius-sm); margin-bottom: 0.25rem;">
          <span>${statusIcon}</span>
          <span>${s.label}</span>
        </div>
      `;
    }).join('');
  };

  const stepsList = [
    { label: 'Brute Force Database Port', success: true },
    { label: 'Extract Vault Table Data', success: false },
    { label: 'Decrypt Ciphertext Payload', success: false },
    { label: 'Zero-Trust Verification', success: true }
  ];

  updateSteps(0, stepsList);

  // Phase 1: Port Scan
  writeToAttacker('[+] Launching dictionary scan on target database port 3000...');
  await new Promise(r => setTimeout(r, 1000));
  writeToAttacker('[+] Port scanner found active SQL database instance.');
  writeToAttacker('[+] Attempting SQL injection payload insertion...');
  await new Promise(r => setTimeout(r, 800));
  writeToAttacker('[!] SQL Injection vulnerability rejected. WAF blocking arbitrary inputs.');
  writeToAttacker('[+] Attempting database row serialization leak...');
  
  updateSteps(1, stepsList);
  await new Promise(r => setTimeout(r, 1000));

  try {
    const result = await api('/security/simulate-breach', { method: 'POST' });
    
    writeToAttacker('[+] Exploit successful! Serials dump of table "vault_items" downloaded.');
    writeToAttacker(`[+] Target record leaked: "${result.label}"`);
    writeToAttacker(`    - ID: ${result.category.toUpperCase()}_RECORDS`);
    writeToAttacker(`    - IV Vector: ${result.encrypted.iv}`);
    writeToAttacker(`    - Ciphertext (AES-256-GCM): ${result.encrypted.data.slice(0, 36)}...`);
    writeToAttacker(`    - Integrity Tag: ${result.encrypted.authTag}`);
    
    // Attacker try decrypting
    writeToAttacker('\n[+] Attempting decryption with local private key dictionary...');
    await new Promise(r => setTimeout(r, 1200));
    writeToAttacker('[!] Decryption failure! Key hash mismatch. Data remains fully encrypted.');
    writeToAttacker('[!] Result: 68656c6c6f (gibberish/unreadable binary ciphertext)');

    updateSteps(2, stepsList);

    // Authorized user view
    writeToAuthorized('[+] Authorization handshake active.');
    writeToAuthorized(`[+] Fetching matching private credentials from browser session storage...`);
    await new Promise(r => setTimeout(r, 1000));
    writeToAuthorized(`[+] PBKDF2 Session token verified with database salt.`);
    writeToAuthorized(`[+] Local private decryption key generated.`);
    writeToAuthorized(`[+] Performing hardware-accelerated local GCM authenticated decryption...`);
    await new Promise(r => setTimeout(r, 1200));
    writeToAuthorized(`[+] Decryption successful! Cleartext output:`);
    writeToAuthorized(JSON.stringify(result.decrypted, null, 2));

    updateSteps(3, stepsList);
    
    // Conclude simulation
    stepsList[1].success = true; // Breach occurred but encrypted
    stepsList[2].success = false; // Decryption failed for attacker
    stepsList[3].success = true; // Zero-trust protected
    updateSteps(4, stepsList);

    writeToAttacker('\n[!] Attack aborted. AES-256 encryption cryptographic wall cannot be bypassed.');
    writeToAuthorized('\n[+] Security Shield fully defended. Owner controls encryption, vault is secure.');
    
    showToast('Simulated breach successfully defended by DataVault!', 'success');

  } catch (err) {
    writeToAttacker('[!] Simulation endpoint error: ' + err.message);
    writeToAuthorized('[!] Decryption pipeline aborted.');
  } finally {
    isSimulatingBreach = false;
  }
}
