// ShopKart - Fully Working Demo with DataVault Integration
const SHOPKART_API = '/api/datavault';
let vaultToken = null;
let appRegistered = false;
let vaultUserData = {};
let cart = [];
let userProfile = { name: 'User', email: '', phone: '', address: '', city: '', pincode: '' };
let selectedCategories = [];

// ===================== SESSION PERSISTENCE =====================
function saveSession() {
  const session = { vaultToken, appRegistered, userProfile, cart, selectedCategories };
  localStorage.setItem('shopkart_session', JSON.stringify(session));
}

function loadSession() {
  try {
    const raw = localStorage.getItem('shopkart_session');
    if (!raw) return false;
    const session = JSON.parse(raw);
    if (session.vaultToken) {
      vaultToken = session.vaultToken;
      appRegistered = session.appRegistered || false;
      userProfile = { ...userProfile, ...session.userProfile };
      cart = session.cart || [];
      selectedCategories = session.selectedCategories || [];
      return true;
    }
  } catch (e) {}
  return false;
}

function clearSession() {
  localStorage.removeItem('shopkart_session');
  vaultToken = null;
  appRegistered = false;
  userProfile = { name: 'User', email: '', phone: '', address: '', city: '', pincode: '' };
  cart = [];
  selectedCategories = [];
}

// ===================== PRODUCTS =====================
const products = [
  { id:1, name:'Samsung Galaxy S24 Ultra 256GB', price:74999, mrp:134999, off:'44%', rating:'★★★★☆ 4.3', reviews:'12,456', tag:'Bestseller', emoji:'📱', cat:'Electronics', desc:'6.8" Dynamic AMOLED, 200MP Camera, Snapdragon 8 Gen 3' },
  { id:2, name:'Sony WH-1000XM5 Wireless Headphones', price:19990, mrp:34990, off:'43%', rating:'★★★★★ 4.7', reviews:'8,291', tag:'Top Rated', emoji:'🎧', cat:'Electronics', desc:'Industry-leading noise cancellation, 30hr battery' },
  { id:3, name:'MacBook Air M3 13" Laptop', price:99990, mrp:119900, off:'17%', rating:'★★★★★ 4.8', reviews:'3,102', tag:'Premium', emoji:'💻', cat:'Electronics', desc:'Apple M3 chip, 8GB RAM, 256GB SSD, Liquid Retina' },
  { id:4, name:'boAt Airdopes 141 TWS Earbuds', price:1099, mrp:4490, off:'76%', rating:'★★★★☆ 4.1', reviews:'89,201', tag:'Deal of the Day', emoji:'🎵', cat:'Electronics', desc:'42H playback, ENx™ Tech, BEAST™ Mode, IPX4' },
  { id:5, name:'Nike Air Max 270 Running Shoes', price:8995, mrp:14995, off:'40%', rating:'★★★★☆ 4.4', reviews:'5,679', tag:'Lightning Deal', emoji:'👟', cat:'Fashion', desc:'Max Air unit, breathable mesh, foam midsole' },
  { id:6, name:'Kindle Paperwhite 16GB', price:13999, mrp:16999, off:'18%', rating:'★★★★★ 4.6', reviews:'21,003', tag:'ShopKart Choice', emoji:'📖', cat:'Books', desc:'6.8" display, adjustable warm light, waterproof' },
  { id:7, name:'Prestige Iris 3B Gas Stove', price:2899, mrp:5295, off:'45%', rating:'★★★★☆ 4.2', reviews:'15,430', tag:'Best Value', emoji:'🍳', cat:'Home & Kitchen', desc:'3 brass burners, powder-coated body, ISI certified' },
  { id:8, name:'JBL Charge 5 Bluetooth Speaker', price:11999, mrp:18999, off:'37%', rating:'★★★★★ 4.5', reviews:'7,820', tag:'Popular', emoji:'🔊', cat:'Electronics', desc:'IP67 waterproof, 20hr playtime, powerbank feature' },
  { id:9, name:'OnePlus Nord Buds 2r', price:2299, mrp:2999, off:'23%', rating:'★★★★☆ 4.0', reviews:'34,210', tag:'New Launch', emoji:'🎶', cat:'Electronics', desc:'12.4mm titanium drivers, AI noise cancellation' },
  { id:10, name:'HP 15s Intel i5 Laptop 512GB SSD', price:42990, mrp:62690, off:'31%', rating:'★★★★☆ 4.2', reviews:'6,145', tag:'Students Pick', emoji:'🖥️', cat:'Electronics', desc:'12th Gen i5, 8GB RAM, 15.6" FHD, Windows 11' }
];

// ===================== RENDER =====================
function renderProducts() {
  const grid = document.getElementById('products-grid');
  grid.innerHTML = products.map(p => `
    <div class="product-card" onclick="showProductDetail(${p.id})">
      <div class="product-img">${p.emoji}</div>
      <div class="product-info">
        <div class="product-name">${p.name}</div>
        <div class="product-rating">${p.rating} (${p.reviews})</div>
        <div class="product-price">
          ₹${p.price.toLocaleString('en-IN')}
          <span class="mrp">₹${p.mrp.toLocaleString('en-IN')}</span>
          <span class="off">${p.off} off</span>
        </div>
        <div class="product-tag">${p.tag}</div>
        <button class="btn-add-cart" onclick="event.stopPropagation();addToCart(${p.id})">
          Add to Cart
        </button>
      </div>
    </div>
  `).join('');
}

// ===================== CART =====================
function addToCart(productId) {
  const product = products.find(p => p.id === productId);
  if (!product) return;
  const existing = cart.find(c => c.id === productId);
  if (existing) { existing.qty++; }
  else { cart.push({ ...product, qty: 1 }); }
  updateCartUI();
  saveSession();
  showToast(`${product.name.slice(0, 30)}... added to cart`, 'success');
}

function removeFromCart(productId) {
  cart = cart.filter(c => c.id !== productId);
  updateCartUI();
  saveSession();
  renderCartPanel();
}

function changeQty(productId, delta) {
  const item = cart.find(c => c.id === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) { removeFromCart(productId); return; }
  updateCartUI();
  saveSession();
  renderCartPanel();
}

function updateCartUI() {
  const totalItems = cart.reduce((s, c) => s + c.qty, 0);
  document.getElementById('cart-count').textContent = totalItems;
  // Update checkout summary
  updateCheckoutSummary();
}

function getCartTotal() {
  return cart.reduce((s, c) => s + c.price * c.qty, 0);
}
function getCartMRP() {
  return cart.reduce((s, c) => s + c.mrp * c.qty, 0);
}

function updateCheckoutSummary() {
  const totalItems = cart.reduce((s, c) => s + c.qty, 0);
  const total = getCartTotal();
  const mrp = getCartMRP();
  const discount = mrp - total;
  const delivery = total >= 499 ? 0 : 49;
  const orderTotal = total + delivery;

  const el = document.getElementById('summary-items');
  if (!el) return;
  el.innerHTML = `
    <div class="summary-row"><span>Items (${totalItems})</span><span>₹${mrp.toLocaleString('en-IN')}</span></div>
    <div class="summary-row"><span>Discount</span><span class="discount">-₹${discount.toLocaleString('en-IN')}</span></div>
    <div class="summary-row"><span>Delivery</span><span class="${delivery === 0 ? 'free' : ''}"">${delivery === 0 ? 'FREE' : '₹' + delivery}</span></div>
    <div class="summary-divider"></div>
    <div class="summary-row total"><span>Order Total</span><span>₹${orderTotal.toLocaleString('en-IN')}</span></div>
  `;
}

// Cart Panel (slide-in)
function toggleCartPanel() {
  const panel = document.getElementById('cart-panel');
  panel.classList.toggle('open');
  if (panel.classList.contains('open')) renderCartPanel();
}

function renderCartPanel() {
  const container = document.getElementById('cart-items-list');
  if (cart.length === 0) {
    container.innerHTML = '<div class="cart-empty"><div style="font-size:3rem;margin-bottom:12px">🛒</div><p>Your cart is empty</p><p style="font-size:0.8rem;color:var(--text-muted)">Add some products to get started!</p></div>';
    return;
  }
  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div class="cart-item-emoji">${item.emoji}</div>
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">₹${item.price.toLocaleString('en-IN')}</div>
        <div class="cart-item-qty">
          <button onclick="changeQty(${item.id},-1)">−</button>
          <span>${item.qty}</span>
          <button onclick="changeQty(${item.id},1)">+</button>
          <button class="cart-item-remove" onclick="removeFromCart(${item.id})">🗑️</button>
        </div>
      </div>
    </div>
  `).join('');

  document.getElementById('cart-panel-total').textContent = `₹${getCartTotal().toLocaleString('en-IN')}`;
}

// ===================== PRODUCT DETAIL =====================
function showProductDetail(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  const inCart = cart.find(c => c.id === id);
  showModal('', `
    <div class="product-detail">
      <div class="pd-top">
        <div class="pd-image">${p.emoji}</div>
        <div class="pd-info">
          <div class="pd-cat">${p.cat}</div>
          <h2 class="pd-name">${p.name}</h2>
          <div class="pd-rating">${p.rating} (${p.reviews} ratings)</div>
          <div class="pd-tag">${p.tag}</div>
          <div class="pd-price">
            <span class="pd-current">₹${p.price.toLocaleString('en-IN')}</span>
            <span class="pd-mrp">₹${p.mrp.toLocaleString('en-IN')}</span>
            <span class="pd-off">${p.off} off</span>
          </div>
          <p class="pd-desc">${p.desc}</p>
          <div class="pd-features">
            <div>✅ Free Delivery</div>
            <div>🔄 7-day Returns</div>
            <div>🛡️ 1 Year Warranty</div>
            <div>💰 Cash on Delivery</div>
          </div>
          <div class="pd-actions">
            <button class="btn-add-cart-lg" onclick="addToCart(${p.id});closeModal()">
              🛒 ${inCart ? `In Cart (${inCart.qty})` : 'Add to Cart'}
            </button>
            <button class="btn-buy-now" onclick="addToCart(${p.id});closeModal();scrollToCheckout()">
              ⚡ Buy Now
            </button>
          </div>
        </div>
      </div>
    </div>
  `);
}

function scrollToCheckout() {
  document.getElementById('checkout-section').scrollIntoView({ behavior: 'smooth' });
}

// ===================== MODAL (generic) =====================
function showModal(title, content) {
  document.getElementById('generic-modal-body').innerHTML = content;
  document.getElementById('generic-modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeModal(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('generic-modal').classList.add('hidden');
  document.body.style.overflow = '';
}

// ===================== TOAST =====================
function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type}`;
  setTimeout(() => t.classList.add('hidden'), 3500);
}

// ===================== VAULT MODAL =====================
function showVaultModal() {
  document.getElementById('vault-modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeVaultModal(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('vault-modal').classList.add('hidden');
  document.body.style.overflow = '';
}
function showStep(stepId) {
  document.querySelectorAll('.vault-step').forEach(s => s.classList.add('hidden'));
  document.getElementById(stepId).classList.remove('hidden');
}

// Step 1: Login
async function handleVaultLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-vault-login');
  const username = document.getElementById('vault-username').value;
  const password = document.getElementById('vault-password').value;
  btn.textContent = 'Signing in...'; btn.disabled = true;
  try {
    const res = await fetch('http://localhost:3000/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    vaultToken = data.token;
    showToast(`Signed in as ${data.user.username}`, 'success');
    if (!appRegistered) {
      const regRes = await fetch(`${SHOPKART_API}/register-app`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultToken })
      });
      if (regRes.ok) appRegistered = true;
    }
    // Fetch vault categories dynamically
    await loadVaultCategories();
    showStep('step-permission');
  } catch (err) {
    showToast(err.message || 'Login failed', 'error');
  } finally { btn.textContent = 'Sign in to DataVault'; btn.disabled = false; }
}

// Category metadata for display
const CATEGORY_META = {
  personal:    { icon: '📋', label: 'Personal Info',   hint: 'Name, address' },
  contacts:    { icon: '📞', label: 'Contacts',        hint: 'Phone, email' },
  financial:   { icon: '💳', label: 'Financial',       hint: 'Payment info' },
  medical:     { icon: '🏥', label: 'Medical Records', hint: 'Health data, reports' },
  credentials: { icon: '🔑', label: 'Credentials',     hint: 'Logins, passwords' },
  documents:   { icon: '📄', label: 'Documents',       hint: 'IDs, certificates' },
  other:       { icon: '📦', label: 'Other',            hint: 'Miscellaneous' }
};

// Fetch user's vault categories and render checkboxes
async function loadVaultCategories() {
  const container = document.getElementById('perm-categories');
  container.innerHTML = '<div class="perm-loading">Loading your vault...</div>';

  try {
    const res = await fetch(`${SHOPKART_API}/vault-categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaultToken })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const cats = data.categories;
    const catKeys = Object.keys(cats);

    if (catKeys.length === 0) {
      container.innerHTML = `
        <div class="perm-empty">
          <p>⚠️ Your vault is empty.</p>
          <p>Go to <a href="http://localhost:3000" target="_blank" class="vault-link">DataVault</a> → Vault → Add items first.</p>
        </div>`;
      return;
    }

    // Auto-check personal & contacts, show all available categories
    container.innerHTML = catKeys.map(key => {
      const meta = CATEGORY_META[key] || { icon: '📦', label: key, hint: '' };
      const autoCheck = ['personal', 'contacts'].includes(key) ? 'checked' : '';
      const labelsHint = cats[key].labels.join(', ');
      return `
        <label class="perm-check">
          <input type="checkbox" value="${key}" ${autoCheck}>
          <span>${meta.icon} ${meta.label}</span>
          <small>${labelsHint || meta.hint} (${cats[key].count} item${cats[key].count > 1 ? 's' : ''})</small>
        </label>`;
    }).join('');

  } catch (err) {
    container.innerHTML = `
      <div class="perm-empty">
        <p>❌ Failed to load categories: ${err.message}</p>
      </div>`;
  }
}

// Step 2: Request Permission
async function requestPermission() {
  const checkboxes = document.querySelectorAll('.perm-check input:checked');
  const categories = Array.from(checkboxes).map(c => c.value);
  selectedCategories = categories;
  const duration = parseInt(document.getElementById('perm-duration').value);
  if (categories.length === 0) { showToast('Select at least one category', 'error'); return; }
  try {
    let res = await fetch(`${SHOPKART_API}/request-data`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaultToken, categories, duration })
    });
    // If app not registered (e.g. server restarted), re-register and retry
    if (!res.ok) {
      const errData = await res.json();
      if (errData.error && errData.error.includes('not registered')) {
        const regRes = await fetch(`${SHOPKART_API}/register-app`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vaultToken })
        });
        if (regRes.ok) {
          appRegistered = true;
          // Retry the request
          res = await fetch(`${SHOPKART_API}/request-data`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vaultToken, categories, duration })
          });
        }
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Request failed');
      }
    }
    const data = await res.json();
    showToast('Permission request sent!', 'success');
    showStep('step-waiting');
    startPolling();
  } catch (err) { showToast(err.message, 'error'); }
}

// Step 3: Poll
let pollInterval = null;
function startPolling() { pollInterval = setInterval(checkPermissionStatus, 3000); }
async function checkPermissionStatus() {
  try {
    const res = await fetch(`${SHOPKART_API}/check-permission`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaultToken })
    });
    const data = await res.json();
    if (data.status === 'approved') { clearInterval(pollInterval); showToast('Approved! Fetching...', 'success'); await fetchVaultData(); }
    else if (data.status === 'rejected') { clearInterval(pollInterval); showToast('Rejected', 'error'); showStep('step-permission'); }
  } catch (err) { console.error(err); }
}

// Step 4: Fetch & Apply Data
async function fetchVaultData() {
  // Use the categories the user selected, fallback to all known ones
  const categories = selectedCategories.length > 0 
    ? selectedCategories 
    : ['personal', 'contacts', 'financial', 'medical', 'credentials', 'documents'];
  let allData = [];
  for (const cat of categories) {
    try {
      const res = await fetch(`${SHOPKART_API}/fetch-data`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultToken, category: cat })
      });
      if (res.ok) {
        const result = await res.json();
        if (result.data?.length > 0) allData.push(...result.data.map(d => ({ ...d, _category: cat })));
      }
    } catch (e) {}
  }
  vaultUserData = allData;

  // Parse user profile from data
  for (const item of allData) {
    const d = item.data;
    if (typeof d === 'object') {
      if (d.name || d.fullName || d.full_name) userProfile.name = d.name || d.fullName || d.full_name;
      if (d.address || d.shipping_address) userProfile.address = d.address || d.shipping_address;
      if (d.phone || d.mobile || d.contact) userProfile.phone = d.phone || d.mobile || d.contact;
      if (d.email) userProfile.email = d.email;
      if (d.city) userProfile.city = d.city;
      if (d.pincode || d.zip) userProfile.pincode = d.pincode || d.zip;
      if (d.state) userProfile.state = d.state;
    }
  }

  // Show done in modal
  const preview = document.getElementById('done-data-preview');
  if (allData.length > 0) {
    preview.innerHTML = allData.map(item => `
      <div class="preview-item">
        <div class="preview-label">${item._category} › ${item.label}</div>
        <div class="preview-value">${typeof item.data === 'object' ? JSON.stringify(item.data) : item.data}</div>
      </div>`).join('');
  } else {
    preview.innerHTML = '<div class="preview-item"><div class="preview-label">No data</div><div class="preview-value">Add data to your vault first.</div></div>';
  }
  showStep('step-done');
  applyVaultDataToSite(allData);
  saveSession();
}

// ===================== APPLY DATA EVERYWHERE =====================
function applyVaultDataToSite(data) {
  const fullAddr = [userProfile.address, userProfile.city, userProfile.pincode].filter(Boolean).join(', ');

  // 1. Navbar - greeting
  document.getElementById('nav-greeting').textContent = `Hello, ${userProfile.name.split(' ')[0]}`;
  
  // 2. Navbar - delivery address
  document.getElementById('delivery-location').textContent = userProfile.city || fullAddr.slice(0, 20) || 'Address set';
  document.getElementById('delivery-pin-section').title = fullAddr;

  // 3. Vault button
  document.getElementById('vault-status-text').textContent = 'Connected ✓';
  document.getElementById('vault-connect-btn').classList.add('vault-connected');

  // 4. Hide vault banner
  document.getElementById('vault-banner').style.display = 'none';

  // 5. Show connected banner
  const connBanner = document.getElementById('connected-banner');
  connBanner.classList.remove('hidden');
  connBanner.querySelector('.conn-name').textContent = userProfile.name;

  // 6. Checkout auto-fill
  fillCheckout();

  // 7. Enable place order
  document.getElementById('btn-place-order').disabled = cart.length === 0;

  // Scroll to checkout
  document.getElementById('checkout-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function fillCheckout() {
  const card = document.getElementById('checkout-card');
  const fullAddr = [userProfile.address, userProfile.city, userProfile.state, userProfile.pincode ? ('- ' + userProfile.pincode) : ''].filter(Boolean).join(', ');

  card.innerHTML = `
    <div class="checkout-filled">
      <h3>📦 Shipping Information <span class="from-vault">from DataVault</span></h3>
      <div class="checkout-field">
        <div class="checkout-field-label">Full Name</div>
        <div class="checkout-field-value">${userProfile.name || '—'}</div>
        <div class="checkout-source">🔐 DataVault</div>
      </div>
      <div class="checkout-field">
        <div class="checkout-field-label">Delivery Address</div>
        <div class="checkout-field-value">${fullAddr || '—'}</div>
        <div class="checkout-source">🔐 DataVault</div>
      </div>
      <div class="checkout-field">
        <div class="checkout-field-label">Phone</div>
        <div class="checkout-field-value">${userProfile.phone || '—'}</div>
        <div class="checkout-source">🔐 DataVault</div>
      </div>
      <div class="checkout-field">
        <div class="checkout-field-label">Email</div>
        <div class="checkout-field-value">${userProfile.email || '—'}</div>
        <div class="checkout-source">🔐 DataVault</div>
      </div>
    </div>`;
}

// ===================== ORDER PLACEMENT =====================
function placeOrder() {
  if (cart.length === 0) { showToast('Add items to cart first', 'error'); return; }
  if (!userProfile.address && userProfile.name === 'User') { showToast('Connect DataVault to fill shipping info', 'error'); return; }

  const orderId = 'SK-' + Date.now().toString(36).toUpperCase();
  const total = getCartTotal();
  const fullAddr = [userProfile.address, userProfile.city, userProfile.state, userProfile.pincode].filter(Boolean).join(', ');

  showModal('', `
    <div class="order-confirmation">
      <div class="order-success-icon">🎉</div>
      <h2>Order Placed Successfully!</h2>
      <p class="order-id">Order ID: <strong>${orderId}</strong></p>
      <div class="order-details">
        <div class="order-detail-row"><span>📦 Items</span><span>${cart.reduce((s,c)=>s+c.qty,0)} items</span></div>
        <div class="order-detail-row"><span>💰 Total</span><span>₹${total.toLocaleString('en-IN')}</span></div>
        <div class="order-detail-row"><span>👤 Name</span><span>${userProfile.name}</span></div>
        <div class="order-detail-row"><span>📍 Ship to</span><span>${fullAddr || 'N/A'}</span></div>
        <div class="order-detail-row"><span>📞 Phone</span><span>${userProfile.phone || 'N/A'}</span></div>
        <div class="order-detail-row"><span>📧 Email</span><span>${userProfile.email || 'N/A'}</span></div>
      </div>
      <div class="order-vault-note">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        Shipping info was auto-filled from your DataVault
      </div>
      <button class="btn-primary-full" onclick="closeModal();cart=[];updateCartUI();showToast('Thanks for shopping!','success')">Done</button>
    </div>`);

  showToast('🎉 Order placed successfully!', 'success');
}

// ===================== AUTH LANDING PAGE =====================
function showAuthTab(tab) {
  document.getElementById('auth-card-signin').classList.toggle('hidden', tab !== 'signin');
  document.getElementById('auth-card-register').classList.toggle('hidden', tab !== 'register');
}

function clearAuthMessages() {
  document.querySelectorAll('.auth-error,.auth-success').forEach(el => el.remove());
}

function showAuthError(containerId, msg) {
  clearAuthMessages();
  const card = document.getElementById(containerId);
  const body = card.querySelector('.auth-card-body');
  const el = document.createElement('div');
  el.className = 'auth-error';
  el.textContent = '❌ ' + msg;
  body.insertBefore(el, body.querySelector('form'));
}

function showAuthSuccess(containerId, msg) {
  clearAuthMessages();
  const card = document.getElementById(containerId);
  const body = card.querySelector('.auth-card-body');
  const el = document.createElement('div');
  el.className = 'auth-success';
  el.textContent = '✅ ' + msg;
  body.insertBefore(el, body.querySelector('form'));
}

// Login via DataVault
async function handleAuthLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('auth-btn-login');
  const username = document.getElementById('auth-username').value;
  const password = document.getElementById('auth-password').value;

  btn.innerHTML = '<div class="spinner" style="width:20px;height:20px;border-width:2px;margin:0"></div> Signing in...';
  btn.disabled = true;
  clearAuthMessages();

  try {
    const res = await fetch('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Invalid credentials');

    vaultToken = data.token;
    userProfile.name = data.user.username;
    document.getElementById('nav-greeting').textContent = `Hello, ${data.user.username}`;

    // Register ShopKart app with DataVault
    try {
      const regRes = await fetch(`${SHOPKART_API}/register-app`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultToken })
      });
      if (regRes.ok) appRegistered = true;
    } catch (e) {}

    // Save session & transition to store
    saveSession();
    enterStore();
  } catch (err) {
    showAuthError('auth-card-signin', err.message);
  } finally {
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Sign in via DataVault';
    btn.disabled = false;
  }
}

// Register on DataVault
async function handleAuthRegister(e) {
  e.preventDefault();
  const btn = document.getElementById('auth-btn-register');
  const username = document.getElementById('reg-username').value;
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;

  btn.innerHTML = '<div class="spinner" style="width:20px;height:20px;border-width:2px;margin:0"></div> Registering...';
  btn.disabled = true;
  clearAuthMessages();

  try {
    const res = await fetch('http://localhost:3000/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');

    showAuthSuccess('auth-card-register', 'Account created! Signing you in...');

    // Auto-login after register
    setTimeout(async () => {
      try {
        const loginRes = await fetch('http://localhost:3000/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const loginData = await loginRes.json();
        if (loginRes.ok) {
          vaultToken = loginData.token;
          userProfile.name = loginData.user.username;
          document.getElementById('nav-greeting').textContent = `Hello, ${loginData.user.username}`;
          try {
            const regRes = await fetch(`${SHOPKART_API}/register-app`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ vaultToken })
            });
            if (regRes.ok) appRegistered = true;
          } catch (e) {}
          saveSession();
          enterStore();
        }
      } catch (e) {}
    }, 1000);
  } catch (err) {
    showAuthError('auth-card-register', err.message);
  } finally {
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg> Register on DataVault';
    btn.disabled = false;
  }
}

// Enter as guest (no vault connection)
function enterAsGuest() {
  enterStore();
}

// Transition from auth to store
function enterStore() {
  const authScreen = document.getElementById('auth-screen');
  const storeWrapper = document.getElementById('store-wrapper');

  // Fade out auth
  authScreen.classList.add('fade-out');

  setTimeout(() => {
    authScreen.style.display = 'none';
    storeWrapper.classList.remove('hidden');
    renderProducts();
    updateCartUI();

    // If we have a vault token, update the UI
    if (vaultToken) {
      document.getElementById('vault-status-text').textContent = 'Connected ✓';
      document.getElementById('vault-connect-btn').classList.add('vault-connected');

      // Hide the vault banner since already authenticated
      document.getElementById('vault-banner').style.display = 'none';

      // Show connected banner
      const connBanner = document.getElementById('connected-banner');
      connBanner.classList.remove('hidden');
      connBanner.querySelector('.conn-name').textContent = userProfile.name;

      // Auto-request data permission
      autoRequestPermission();
    }
  }, 500);
}

// Auto-request permission after login
async function autoRequestPermission() {
  if (!appRegistered || !vaultToken) return;
  try {
    // Fetch which categories the user actually has
    let categories = ['personal', 'contacts'];
    try {
      const catRes = await fetch(`${SHOPKART_API}/vault-categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultToken })
      });
      if (catRes.ok) {
        const catData = await catRes.json();
        const available = Object.keys(catData.categories || {});
        if (available.length > 0) categories = available;
      }
    } catch (e) {}
    selectedCategories = categories;
    const res = await fetch(`${SHOPKART_API}/request-data`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaultToken, categories, duration: 24 })
    });
    if (res.ok) {
      showToast('📋 Data access request sent to DataVault. Approve it to auto-fill checkout!', 'info');
      startPolling();
    }
  } catch (e) {}
}

// Verify vault permission is still active
async function verifyVaultAccess() {
  if (!vaultToken || !appRegistered) return false;
  try {
    // Check if our permission is still approved
    const res = await fetch(`${SHOPKART_API}/check-permission`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaultToken })
    });
    if (!res.ok) return false;
    const result = await res.json();
    return result.status === 'approved';
  } catch (e) {
    return false;
  }
}

// Clear personal data but keep user logged in
function clearVaultData() {
  userProfile = { name: 'Guest', email: '', phone: '', address: '', city: '', pincode: '', state: '' };
  vaultUserData = {};

  // Reset greeting
  document.getElementById('nav-greeting').textContent = 'Hello, Guest';

  // Reset UI to show vault connect banner
  const connBanner = document.getElementById('connected-banner');
  if (connBanner) connBanner.classList.add('hidden');
  const vaultBanner = document.getElementById('vault-banner');
  if (vaultBanner) vaultBanner.style.display = '';

  document.getElementById('vault-status-text').textContent = 'Not Connected';
  document.getElementById('vault-connect-btn').classList.remove('vault-connected');
  document.getElementById('delivery-location').textContent = 'Select location';

  // Reset checkout to default
  const card = document.getElementById('checkout-card');
  if (card) {
    card.innerHTML = `
      <div class="checkout-empty">
        <p>🔗 Connect your DataVault to auto-fill shipping & payment info</p>
      </div>`;
  }

  saveSession();
}

// ===================== INIT =====================
document.addEventListener('DOMContentLoaded', async () => {
  // Check for existing session
  if (loadSession()) {
    // Session found — skip auth, go straight to store
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('store-wrapper').classList.remove('hidden');
    document.getElementById('nav-greeting').textContent = `Hello, ${userProfile.name.split(' ')[0]}`;
    renderProducts();
    updateCartUI();

    if (vaultToken) {
      // Verify permission is still valid
      const hasAccess = await verifyVaultAccess();

      if (hasAccess) {
        // Permission still active — show data
        document.getElementById('vault-status-text').textContent = 'Connected ✓';
        document.getElementById('vault-connect-btn').classList.add('vault-connected');
        document.getElementById('vault-banner').style.display = 'none';
        const connBanner = document.getElementById('connected-banner');
        connBanner.classList.remove('hidden');
        connBanner.querySelector('.conn-name').textContent = userProfile.name;

        if (userProfile.address || userProfile.phone || userProfile.email) {
          const fullAddr = [userProfile.address, userProfile.city, userProfile.pincode].filter(Boolean).join(', ');
          document.getElementById('delivery-location').textContent = userProfile.city || fullAddr.slice(0, 20) || 'Address set';
          fillCheckout();
        }
      } else {
        // Permission revoked — clear personal data, keep user logged in
        clearVaultData();
        showToast('⚠️ DataVault access was revoked. Personal data cleared.', 'info');
      }
    }
  }
  // Otherwise auth screen shows by default
});
