// ===== products.js =====
/**
 * Product Catalog
 * Live data is fetched from the backend API (MongoDB via Render).
 */

const API_BASE_URL = "https://stackblitz-zentra-client1.onrender.com/api";

/**
 * Guest identity that survives browsers which block cross-site cookies
 * (Safari, Brave, iPhone). The backend's ID is stored in localStorage and
 * sent as X-Guest-Id on every API call, so cart, checkout and My Orders all
 * stay linked to this device.
 */
const GUEST_ID_KEY = 'zt_guest_id';
(function attachGuestIdToApiCalls() {
  const nativeFetch = window.fetch.bind(window);
  const readId = () => { try { return localStorage.getItem(GUEST_ID_KEY); } catch { return null; } };
  const saveId = (id) => { try { localStorage.setItem(GUEST_ID_KEY, id); } catch { /* private mode */ } };

  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!url.startsWith(API_BASE_URL)) return nativeFetch(input, init);

    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    const stored = readId();
    if (stored) headers.set('X-Guest-Id', stored);

    const response = await nativeFetch(input, { ...init, headers, credentials: init.credentials || 'include' });
    const fromServer = response.headers.get('X-Guest-Id');
    if (fromServer && fromServer !== stored) saveId(fromServer);
    return response;
  };
})();
/** Format price in Indian Rupees */
function formatPrice(amount) {
  const n = Number(amount ?? 0);
  return '₹' + n.toLocaleString('en-IN');
}

/** Live products fetched from the backend database */
let LIVE_PRODUCTS = [];

function getProductId(product) {
  if (!product) return null;
  return product._id ?? product.id ?? product.productId ?? null;
}

function normalizeProductImages(product) {
  if (!product) return [];

  const raw = Array.isArray(product.images)
    ? product.images
    : (product.image ? [product.image] : []);

  if (!Array.isArray(raw)) return [];

  return raw
    .map(img => {
      if (!img) return null;
      if (typeof img === 'string') return img;
      if (typeof img === 'object') {
        return img.url || img.src || img.imageUrl || img.path || img.file || null;
      }
      return null;
    })
    .filter(Boolean);
}

function normalizeProductSizes(product) {
  if (product && Array.isArray(product.sizes) && product.sizes.length) return product.sizes;
  return ['Free Size'];
}

function getCategoryLabel(product) {
  if (!product) return 'Uncategorized';
  if (typeof product.categoryLabel === 'string' && product.categoryLabel.trim()) return product.categoryLabel;
  if (product.category) return String(product.category).replace(/_/g, ' ');
  return 'Uncategorized';
}

/** Find product by ID (MongoDB _id + optional id/productId fallbacks) */
function getProductById(id) {
  const target = id == null ? null : String(id);
  if (!target) return null;
  return LIVE_PRODUCTS.find(p => {
    const pid = getProductId(p);
    return pid != null && String(pid) === target;
  }) || null;
}

/**
 * Normalize a category string so admin-saved values (e.g. "Hijab", "3-Piece Set")
 * match the storefront's filter-button slugs (e.g. "hijabs", "3_piece_sets"),
 * regardless of casing, spacing/hyphens/underscores, or singular/plural form.
 */
function normalizeCategory(str) {
  if (!str) return '';
  let s = String(str).toLowerCase().replace(/[\s_-]+/g, '');
  if (s.endsWith('ies')) {
    s = s.slice(0, -3) + 'y'; // nighties -> nighty
  } else if (s.endsWith('s') && !s.endsWith('ss')) {
    s = s.slice(0, -1); // hijabs -> hijab, sarees -> saree, anarkalis -> anarkali
  }
  return s;
}

/** Filter products by category and search query */
function filterProducts(category, query) {
  let filtered = LIVE_PRODUCTS;

  if (category && category !== 'all') {
    const target = normalizeCategory(category);
    filtered = filtered.filter(p => normalizeCategory(p.category) === target);
  }

  if (query && query.trim()) {
    const q = query.trim().toLowerCase();
    filtered = filtered.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q) ||
      ((p.categoryLabel || '').toString().toLowerCase().includes(q)) ||
      ((p.category || '').toString().replace(/_/g, ' ').toLowerCase().includes(q))
    );
  }

  return filtered;
}


// ===== whatsapp.js =====
/**
 * WhatsApp Integration Module
 * Configure phone number and community link below for production use.
 */

const WhatsAppConfig = {
  // Merchant WhatsApp number (with country code, no + or spaces)
  phoneNumber: '919500820522',

  // Optional: WhatsApp community/group invite link
  communityLink: '',

  // Shop name for message templates
  shopName: 'Zentra Trends'
};

/**
 * Build a WhatsApp chat URL with pre-filled message
 * @param {string} message - Pre-filled message text
 * @returns {string} WhatsApp deep link URL
 */
function getWhatsAppUrl(message) {
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${WhatsAppConfig.phoneNumber}?text=${encoded}`;
}

/**
 * Open WhatsApp inquiry chat
 * @param {string} [customMessage] - Optional custom message
 */
function openWhatsAppInquiry(customMessage) {
  const message = customMessage || `Hi ${WhatsAppConfig.shopName}! I'd like to inquire about your products.`;
  window.open(getWhatsAppUrl(message), '_blank', 'noopener');
}

/**
 * Open WhatsApp community/group link (falls back to inquiry chat)
 */
function openWhatsAppCommunity() {
  if (WhatsAppConfig.communityLink) {
    window.open(WhatsAppConfig.communityLink, '_blank', 'noopener');
  } else {
    openWhatsAppInquiry();
  }
}

/**
 * Build order confirmation message for WhatsApp notification
 * @param {Object} order - Order object
 * @param {string} paymentMethod - Payment method label
 * @returns {string} Formatted order message
 */
function buildOrderConfirmationMessage(order, paymentMethod) {
  const s = order.shipping;
  const items = order.items.map(item =>
    `• ${item.name} × ${item.quantity} — ${formatPrice(item.subtotal)}`
  ).join('\n');
  const address = [s.addressLine1, s.addressLine2, s.city, s.state, s.pincode].filter(Boolean).join(', ');
  
  return [
    `🛍️ *New Order — ${WhatsAppConfig.shopName}*`,
    ``,
    `*Order ID:* ${order.orderNumber}`,
    ``,
    `*Items:*`,
    items,
    ``,
    `*Subtotal:* ${formatPrice(order.subtotal)}`,
    `*Total:* ${formatPrice(order.grandTotal)}`,
    ``,
    `*Customer Details:*`,
    `Name: ${s.fullName}`,
    `Phone: ${s.phone}`,
    s.email ? `Email: ${s.email}` : '',
    `Address: ${address}`,
    ``,
    `*Payment:* ${getPaymentMethodLabel(paymentMethod)}`
  ].filter(line => line !== '').join('\n');
}

/**
 * Trigger WhatsApp order confirmation workflow
 * Opens WhatsApp with order details — ready for backend webhook integration
 * @param {Object} order - Complete order object
 * @param {string} paymentMethod - Payment method key
 */
function sendOrderWhatsAppConfirmation(order, paymentMethod) {
  const message = buildOrderConfirmationMessage(order, paymentMethod);
  window.open(getWhatsAppUrl(message), '_blank', 'noopener');
}

/**
 * Initialize WhatsApp floating button and contact buttons
 */
function initWhatsApp() {
  const floatBtn = document.getElementById('whatsappFloat');
  const contactBtn = document.getElementById('contactWhatsAppBtn');

  // Real links (not JS popups) so they open the WhatsApp app reliably on
  // phones and inside in-app browsers that block window.open.
  const inquiryUrl = getWhatsAppUrl(`Hi ${WhatsAppConfig.shopName}! I'd like to inquire about your products.`);

  if (floatBtn) {
    floatBtn.href = WhatsAppConfig.communityLink || inquiryUrl;
    floatBtn.target = '_blank';
    floatBtn.rel = 'noopener';
  }

  if (contactBtn) {
    contactBtn.href = inquiryUrl;
    contactBtn.target = '_blank';
    contactBtn.rel = 'noopener';
  }
}


// ===== cart.js (LIVE BACKEND VERSION) =====
/** * Shopping Cart Module 
 * Backend is the source of truth (guest cookie session) — no localStorage. 
 * `cart` holds server-shaped items: { product, name, image, price, stock, quantity, subtotal } 
 */
let cart = [];
let cartSubtotal = 0;

/** Load the cart from the backend (creates an empty guest cart if none exists) */
async function loadCart() {  
  try {    
    const res = await fetch(`${API_BASE_URL}/cart`, { credentials: 'include' });    
    const data = await res.json();    
    cart = data.items || [];
    cartSubtotal = data.subtotal || 0;
  } catch (err) {    
    console.error('Failed to load cart:', err);    
    cart = [];    
    cartSubtotal = 0;  
  }  
  updateCartUI();
}

/** * Add a product to the cart (or increase its quantity) 
 * @param {string} productId - Mongo _id of the product 
 * @param {number} quantity 
 * @param {string} [name] - used only for the toast message 
 */
async function addToCart(productId, quantity = 1, name = 'Item') {  
  try {    
    const res = await fetch(`${API_BASE_URL}/cart/items`, {      
      method: 'POST',      
      credentials: 'include',      
      headers: { 'Content-Type': 'application/json' },      
      body: JSON.stringify({ productId, quantity })    
    });    
    if (!res.ok) {      
      let data = null;
      try { data = await res.json(); } catch (_) {}
      showToast(data?.error || 'Could not add item to cart.');
      return;    
    }    
    // Refresh from server-side cookie session cart (single source of truth)
    await loadCart();
    showToast(`${name} added to cart`);  
  } catch (err) {    
    console.error('Add to cart failed:', err);    
    showToast('Could not reach the server. Please try again.');  
  }
}

/** Set an item's quantity (0 removes it) */
async function updateCartItemQty(productId, quantity) {  
  try {    
    const res = await fetch(`${API_BASE_URL}/cart/items/${productId}`, {      
      method: 'PUT',      
      credentials: 'include',      
      headers: { 'Content-Type': 'application/json' },      
      body: JSON.stringify({ quantity })    
    });    
    if (!res.ok) {      
      let data = null;
      try { data = await res.json(); } catch (_) {}
      showToast(data?.error || 'Could not update cart.');
      return;    
    }    
    // Refresh from server-side cookie session cart (single source of truth)
    await loadCart();
  } catch (err) {    
    console.error('Update cart failed:', err);    
    showToast('Could not reach the server. Please try again.');  
  }
}

/** Remove a single item from the cart */
async function removeFromCart(productId) {  
  try {    
    const res = await fetch(`${API_BASE_URL}/cart/items/${productId}`, {      
      method: 'DELETE',      
      credentials: 'include'    
    });    
    if (!res.ok) {      
      let data = null;
      try { data = await res.json(); } catch (_) {}
      showToast(data?.error || 'Could not remove item from cart.');
      return;
    }
    // Refresh from server-side cookie session cart (single source of truth)
    await loadCart();
  } catch (err) {    
    console.error('Remove from cart failed:', err);    
    showToast('Could not reach the server. Please try again.');  
  }
}

function getCartItems() { return cart; }
function getCartTotal() { return cartSubtotal; }
function getCartCount() { return cart.reduce((sum, item) => sum + item.quantity, 0); }

/** Clear cart on the server (used after a successful checkout) */
async function clearCart() {  
  try {    
    await fetch(`${API_BASE_URL}/cart`, { method: 'DELETE', credentials: 'include' });  
  } catch (err) {    
    console.error('Clear cart failed:', err);  
  }
  // Refresh from server-side cookie session cart (single source of truth)
  await loadCart();
}

/** Update cart badge count and sidebar contents */
function updateCartUI() {  
  const countEl = document.getElementById('cartCount');  
  const itemsEl = document.getElementById('cartItems');  
  const emptyEl = document.getElementById('cartEmpty');  
  const footerEl = document.getElementById('cartFooter');  
  const totalEl = document.getElementById('cartTotal');  
  const count = getCartCount();  
  
  if (countEl) {    
    countEl.textContent = count;    
    if (count > 0) {      
      countEl.classList.add('bump');      
      setTimeout(() => countEl.classList.remove('bump'), 300);    
    }  
  }  
  
  if (!itemsEl) return;  
  
  if (cart.length === 0) {    
    emptyEl.hidden = false;    
    itemsEl.innerHTML = '';    
    footerEl.hidden = true;    
    return;  
  }  
  
  emptyEl.hidden = true;  
  footerEl.hidden = false;  
  itemsEl.innerHTML = cart.map(item => `    
    <li class="cart-item">      
      <img class="cart-item__image" src="${item.image}" alt="${item.name}" loading="lazy">      
      <div class="cart-item__info">        
        <p class="cart-item__name">${item.name}</p>        
        <p class="cart-item__meta">Qty: ${item.quantity}</p>        
        <p class="cart-item__price">${formatPrice(item.subtotal)}</p>        
        <button class="cart-item__remove" data-remove-id="${item.product}">Remove</button>      
      </div>    
    </li>  
  `).join('');  
  
  if (totalEl) totalEl.textContent = formatPrice(getCartTotal());  
  
  itemsEl.querySelectorAll('[data-remove-id]').forEach(btn => {    
    btn.addEventListener('click', () => removeFromCart(btn.dataset.removeId));  
  });
}

function openCart() {  
  const sidebar = document.getElementById('cartSidebar');  
  const overlay = document.getElementById('cartOverlay');  
  sidebar.hidden = false;  
  overlay.hidden = false;  
  requestAnimationFrame(() => {    
    sidebar.classList.add('open');    
    overlay.classList.add('visible');  
  });  
  document.body.style.overflow = 'hidden';
}

function closeCart() {  
  const sidebar = document.getElementById('cartSidebar');  
  const overlay = document.getElementById('cartOverlay');  
  sidebar.classList.remove('open');  
  overlay.classList.remove('visible');  
  document.body.style.overflow = '';  
  setTimeout(() => {    
    sidebar.hidden = true;    
    overlay.hidden = true;  
  }, 300);
}

function initCart() {  
  loadCart();  
  document.getElementById('cartBtn')?.addEventListener('click', openCart);  
  document.getElementById('cartClose')?.addEventListener('click', closeCart);  
  document.getElementById('cartOverlay')?.addEventListener('click', closeCart);  
  document.getElementById('cartCheckoutBtn')?.addEventListener('click', async () => {    
    closeCart();    
    await openCheckout();  
  });
}


// ===== checkout.js (LIVE BACKEND VERSION) =====
/** * Checkout & Order Confirmation Module 
 * Cash on Delivery goes through the server-side cart (/api/orders/checkout).
 * Online payments create a Razorpay order on the server
 * (/api/orders/razorpay/create), open the Razorpay popup, then poll
 * /api/orders/:id/payment-status until the webhook marks the order paid.
 */

/** Live delivery charge fetched from backend when pincode is entered */
let checkoutDeliveryCharge = 0;
let checkoutDeliveryMeta = { pincode: '', areaName: '', isDefault: true };
let deliveryChargeRequestId = 0;

/** Fetch delivery charge for a pincode from the backend lookup table */
async function fetchDeliveryCharge(pincode) {
  const normalized = String(pincode || '').trim();
  if (!/^\d{6}$/.test(normalized)) {
    checkoutDeliveryCharge = 0;
    checkoutDeliveryMeta = { pincode: normalized, areaName: '', isDefault: true };
    renderOrderSummary();
    updatePaymentAmount();
    return;
  }

  const requestId = ++deliveryChargeRequestId;
  try {
    const res = await fetch(`${API_BASE_URL}/delivery-charge?pincode=${encodeURIComponent(normalized)}`);
    const data = await res.json();
    if (requestId !== deliveryChargeRequestId) return;
    if (!res.ok) throw new Error(data.error || 'Could not fetch delivery charge');

    checkoutDeliveryCharge = Number(data.deliveryCharge) || 0;
    checkoutDeliveryMeta = {
      pincode: data.pincode,
      areaName: data.areaName || '',
      isDefault: !!data.isDefault,
    };
  } catch (err) {
    if (requestId !== deliveryChargeRequestId) return;
    console.error('Delivery charge lookup failed:', err);
    checkoutDeliveryCharge = 0;
    checkoutDeliveryMeta = { pincode: normalized, areaName: '', isDefault: true };
  }

  renderOrderSummary();
  updatePaymentAmount();
}

function getCheckoutDeliveryCharge() {
  return checkoutDeliveryCharge;
}

function getCheckoutGrandTotal() {
  return getCartTotal() + getCheckoutDeliveryCharge();
}

/** * "Buy Now" from the product detail modal: add the item to the real cart, 
 * then open checkout. (The backend has no separate single-item checkout — 
 * checkout always reads the server cart — so Buy Now just fast-tracks into it.) 
 */
async function buyNow(productId, quantity, name) {  
  await addToCart(productId, quantity, name);  
  await openCheckout();
}

/** Open checkout modal */
async function openCheckout() {  
  const modal = document.getElementById('checkoutModal');  
  await loadCart();
  checkoutDeliveryCharge = 0;
  checkoutDeliveryMeta = { pincode: '', areaName: '', isDefault: true };
  const pincodeField = document.getElementById('postalCode');
  if (pincodeField && pincodeField.value.trim()) {
    await fetchDeliveryCharge(pincodeField.value.trim());
  } else {
    renderOrderSummary();  
    updatePaymentAmount();
  }
  modal.hidden = false;  
  document.body.style.overflow = 'hidden';
}

/** Close checkout modal */
function closeCheckout() {  
  const modal = document.getElementById('checkoutModal');  
  modal.hidden = true;  
  if (!isAnyModalOpen()) {    
    document.body.style.overflow = '';  
  }
}

/** Render order summary in checkout modal, from the live cart */
function renderOrderSummary() {  
  const summaryEl = document.getElementById('orderSummary');  
  const items = getCartItems();  
  if (!items.length) {    
    summaryEl.innerHTML = '<p>No items in order.</p>';    
    return;  
  }  
  const subtotal = getCartTotal();  
  const deliveryCharge = getCheckoutDeliveryCharge();
  const total = getCheckoutGrandTotal();
  const deliveryLabel = deliveryCharge > 0
    ? formatPrice(deliveryCharge)
    : (checkoutDeliveryMeta.pincode ? 'Free' : 'Enter pincode');
  const deliveryNote = checkoutDeliveryMeta.areaName
    ? ` (${checkoutDeliveryMeta.areaName})`
    : (checkoutDeliveryMeta.isDefault && checkoutDeliveryMeta.pincode ? ' (default rate)' : '');
  const itemsHtml = items.map(item => `    
    <div class="order-summary__item">      
      <div>        
        <div class="order-summary__item-name">${item.name}</div>        
        <div class="order-summary__item-meta">Qty: ${item.quantity}</div>      
      </div>      
      <span>${formatPrice(item.subtotal)}</span>    
    </div>  
  `).join('');  
  summaryEl.innerHTML = `    
    ${itemsHtml}    
    <div class="order-summary__row">      
      <span>Subtotal</span>      
      <span>${formatPrice(subtotal)}</span>    
    </div>    
    <div class="order-summary__row">      
      <span>Delivery${deliveryNote}</span>      
      <span>${deliveryLabel}</span>    
    </div>    
    <div class="order-summary__total">      
      <span>Total</span>      
      <span>${formatPrice(total)}</span>    
    </div>  
  `;
}

function updatePaymentAmount() {  
  const total = getCheckoutGrandTotal();  
  const amountEl = document.getElementById('placeOrderAmount');  
  if (amountEl) amountEl.textContent = formatPrice(total);  
  updatePlaceOrderButtonLabel();
}

function updatePlaceOrderButtonLabel() {  
  const btn = document.getElementById('placeOrderBtn');  
  const amountEl = document.getElementById('placeOrderAmount');  
  if (!btn || !amountEl) return;  
  const selected = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'cod';  
  const prefix = selected === 'cod' ? 'Place Order — Pay on Delivery ' : 'Proceed to Pay ';  
  btn.childNodes[0].textContent = prefix;
}

function validateCheckoutForm(form) {  
  let valid = true;  
  const requiredFields = form.querySelectorAll('[required]');  
  requiredFields.forEach(field => {    
    if (!field.value.trim()) {      
      field.classList.add('error');      
      valid = false;    
    } else {      
      field.classList.remove('error');    
    }  
  });  
  const email = form.querySelector('#email');  
  if (email && email.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {    
    email.classList.add('error');    
    valid = false;  
  }  
  const mobile = form.querySelector('#mobile');  
  if (mobile && mobile.value && !/^[\d\s+\-()]{10,15}$/.test(mobile.value)) {    
    mobile.classList.add('error');    
    valid = false;  
  }  
  return valid;
}

/** Collect customer details and map them to the backend's `shipping` shape */
function collectShippingDetails(form) {  
  const fd = new FormData(form);  
  return {    
    fullName: fd.get('fullName'),    
    phone: fd.get('mobile'),    
    email: fd.get('email') || '',    
    addressLine1: [fd.get('houseNo'), fd.get('street')].filter(Boolean).join(', '),    
    addressLine2: [fd.get('area'), fd.get('landmark')].filter(Boolean).join(', '),    
    city: fd.get('city'),    
    state: fd.get('state'),    
    pincode: fd.get('postalCode'),  
  };
}

function getPaymentMethodLabel(value) {  
  const labels = { cod: 'Cash on Delivery', upi: 'UPI', card: 'Credit / Debit Card', emi: 'EMI', netbanking: 'Net Banking' };  
  return labels[value] || value;
}

/** * Validate the form, then submit checkout straight to the backend. 
 * Online payment methods (UPI/Card/EMI/Net Banking) aren't wired to a 
 * payment gateway yet — only Cash on Delivery goes through for now. 
 */
async function placeOrder(form) {  
  await loadCart();
  if (!validateCheckoutForm(form)) {    
    showToast('Please fill in all required fields correctly.');    
    return;  
  }  
  const items = getCartItems();  
  if (!items.length) {    
    showToast('Your cart is empty.');    
    return;  
  }

  const pincode = form.querySelector('#postalCode')?.value?.trim();
  if (!pincode) {
    showToast('Please enter your postal code.');
    return;
  }
  await fetchDeliveryCharge(pincode);

  const paymentMethod = form.querySelector('input[name="paymentMethod"]:checked')?.value || 'cod';  
  if (paymentMethod === 'cod') {
    await finalizeOrder(form, paymentMethod);
    return;
  }
  await startRazorpayCheckout(form, paymentMethod);
}

/** Poll backend until webhook marks the order as paid */
async function pollPaymentStatus(orderId, maxAttempts = 30, intervalMs = 2000) {
  showOrderStatusUI('Confirming Payment...', 'Please wait while we verify your transaction.', true);
  
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const res = await fetch(`${API_BASE_URL}/orders/${orderId}/payment-status`);
      const data = await res.json();
      if (res.ok && data.paid) {
        return data;
      }
    } catch (e) {
      console.error('Polling error:', e);
    }
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  
  hideOrderStatusUI();
  throw new Error('Payment confirmation timed out. If amount was deducted, contact support with your order ID.');
}

function showOrderStatusUI(title, message, showLoader = false) {
  let overlay = document.getElementById('orderStatusOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'orderStatusOverlay';
    overlay.className = 'order-status-overlay';
    document.body.appendChild(overlay);
  }
  
  overlay.innerHTML = `
    <div class="order-status-box">
      ${showLoader ? '<div class="loader"></div>' : '<div class="icon">✅</div>'}
      <h2>${title}</h2>
      <p>${message}</p>
    </div>
  `;
  overlay.style.display = 'flex';
}

function hideOrderStatusUI() {
  const overlay = document.getElementById('orderStatusOverlay');
  if (overlay) overlay.style.display = 'none';
}

async function startRazorpayCheckout(form, paymentMethod) {
  const btn = document.getElementById('placeOrderBtn');
  if (btn) btn.disabled = true;
  const shipping = collectShippingDetails(form);

  try {
    const res = await fetch(`${API_BASE_URL}/orders/razorpay/create`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shipping, notes: '' }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not start online payment.');
      if (btn) btn.disabled = false;
      return;
    }

    if (typeof Razorpay === 'undefined') {
      showToast('Payment gateway failed to load. Please refresh and try again.');
      if (btn) btn.disabled = false;
      return;
    }

    const options = {
      key: data.keyId,
      amount: data.amountPaise,
      currency: data.currency || 'INR',
      name: 'Zentra Trends',
      description: `Order ${data.orderNumber}`,
      order_id: data.razorpayOrderId,
      prefill: {
        name: shipping.fullName,
        contact: shipping.phone,
        email: shipping.email || '',
      },
      theme: { color: '#4c1d80' },
      handler: async function (response) {
        try {
          // Success callback from Razorpay popup. Send Razorpay's signed receipt
          // to the backend, which verifies the signature and marks the order
          // paid (the dashboard webhook does the same as a backup), then poll.
          try {
            await fetch(`${API_BASE_URL}/orders/${data.orderId}/verify-payment`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
          } catch (verifyErr) {
            console.warn('Direct payment verification failed; waiting for webhook.', verifyErr);
          }
          const orderData = await pollPaymentStatus(data.orderId);
          
          await loadCart();
          closeCheckout();
          hideOrderStatusUI();
          showOrderConfirmation(orderData, paymentMethod, true);
          form.reset();
          document.getElementById('country').value = 'India';
        } catch (err) {
          console.error(err);
          showToast(err.message || 'Payment received but confirmation is pending.');
          hideOrderStatusUI();
        }
      },
      modal: {
        ondismiss: function () {
          showToast('Payment cancelled.');
          if (btn) btn.disabled = false;
        },
      },
    };

    const rzp = new Razorpay(options);
    rzp.on('payment.failed', function (response) {
      console.error('Razorpay payment failed:', response.error);
      showToast(response.error?.description || 'Payment failed. Please try again.');
      if (btn) btn.disabled = false;
    });
    rzp.open();
  } catch (err) {
    console.error('Razorpay checkout failed:', err);
    showToast('Could not reach the payment server. Please try again.');
    if (btn) btn.disabled = false;
  }
}

/** * Submit the order to the real backend. The server re-reads the cart, 
 * re-validates price/stock, and creates the Order — nothing here is trusted 
 * client-side except the shipping form. 
 */
async function finalizeOrder(form, paymentMethod) {  
  const btn = document.getElementById('placeOrderBtn');  
  if (btn) btn.disabled = true;  
  const shipping = collectShippingDetails(form);  
  try {    
    const res = await fetch(`${API_BASE_URL}/orders/checkout`, {      
      method: 'POST',      
      credentials: 'include',      
      headers: { 'Content-Type': 'application/json' },      
      body: JSON.stringify({ shipping, paymentMethod })    
    });    
    const order = await res.json();    
    if (!res.ok) {      
      showToast(order.error || 'Could not place your order. Please try again.');      
      return;    
    }    
    // Cart is cleared server-side — refresh from /cart as the source of truth.
    await loadCart();
    sendOrderWhatsAppConfirmation(order, paymentMethod);    
    closeCheckout();    
    showOrderConfirmation(order, paymentMethod);    
    form.reset();    
    document.getElementById('country').value = 'India';  
  } catch (err) {    
    console.error('Checkout failed:', err);    
    showToast('Could not reach the server. Please check your connection and try again.');  
  } finally {    
    if (btn) btn.disabled = false;  
  }
}

/** Show order confirmation modal, using the real Order document from the backend */
function showOrderConfirmation(order, paymentMethod, isOnlinePaid = false) {  
  const modal = document.getElementById('confirmationModal');  
  const content = document.getElementById('confirmationContent');  
  const s = order.shipping;  
  const address = [s.addressLine1, s.addressLine2, s.city, s.state, s.pincode].filter(Boolean).join(', ');  
  const itemsHtml = (order.items || []).map(item =>    
    `<li>${item.name} — Qty: ${item.quantity} — ${formatPrice(item.subtotal ?? (item.price * item.quantity))}</li>`  
  ).join('');  
  const paymentLine = isOnlinePaid || order.paymentStatus === 'paid'
    ? `Payment: ${getPaymentMethodLabel(paymentMethod)} — Paid`
    : `Payment: ${getPaymentMethodLabel(paymentMethod)} — To be collected on delivery`;
  const title = isOnlinePaid || order.paymentStatus === 'paid'
    ? 'Payment Successful, Order Placed'
    : 'Order Successful!';
  content.innerHTML = `    
    <div class="confirmation__icon">      
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">        
        <path d="M20 6L9 17l-5-5"/>      
      </svg>    
    </div>    
    <h2 class="confirmation__title">${title}</h2>    
    <p class="confirmation__subtitle">Thank you for shopping with Zentra Trends</p>    
    <div class="confirmation__section">      
      <h4>Order ID</h4>      
      <p class="confirmation__order-id">${order.orderNumber}</p>    
    </div>    
    <div class="confirmation__section">      
      <h4>Order Summary</h4>      
      <ul>${itemsHtml}</ul>      
      <p style="margin-top: 0.5rem;">Subtotal: ${formatPrice(order.subtotal ?? getCartTotal())}</p>
      <p>Delivery: ${formatPrice(order.shippingFee ?? getCheckoutDeliveryCharge())}</p>
      <p style="font-weight: 600;">Total: ${formatPrice(order.grandTotal ?? getCheckoutGrandTotal())}</p>      
      <p>${paymentLine}</p>    
    </div>    
    <div class="confirmation__section">      
      <h4>Delivery Details</h4>      
      <p><strong>${s.fullName}</strong></p>      
      <p>${s.phone}${s.email ? ' · ' + s.email : ''}</p>      
      <p>${address}</p>    
    </div>    
    <button class="btn btn--primary btn--full" data-close-modal style="margin-top: 1rem;">      
      Continue Shopping    
    </button>  
  `;  
  modal.hidden = false;  
  document.body.style.overflow = 'hidden';
}

function isAnyModalOpen() {  
  return document.querySelectorAll('.modal:not([hidden])').length > 0;
}

function initPaymentAccordion() {  
  const accordion = document.getElementById('paymentAccordion');  
  if (!accordion) return;  
  const items = accordion.querySelectorAll('.payment-item');  
  
  function selectItem(item) {    
    items.forEach(i => {      
      const isTarget = i === item;      
      i.classList.toggle('open', isTarget);      
      i.querySelector('input[type="radio"]').checked = isTarget;      
      i.querySelector('[data-toggle]').setAttribute('aria-checked', isTarget);    
    });    
    updatePlaceOrderButtonLabel();  
  }  
  
  items.forEach(item => {    
    const row = item.querySelector('[data-toggle]');    
    row.addEventListener('click', () => selectItem(item));    
    row.addEventListener('keydown', (e) => {      
      if (e.key === 'Enter' || e.key === ' ') {        
        e.preventDefault();        
        selectItem(item);      
      }    
    });  
  });
}

function initCheckout() {  
  const form = document.getElementById('checkoutForm');  
  if (form) {    
    form.addEventListener('submit', (e) => {      
      e.preventDefault();      
      placeOrder(form);    
    });    
    form.querySelectorAll('input, textarea').forEach(field => {      
      field.addEventListener('input', () => field.classList.remove('error'));    
    });
    const pincodeField = form.querySelector('#postalCode');
    if (pincodeField) {
      pincodeField.addEventListener('input', () => {
        const value = pincodeField.value.trim();
        if (/^\d{6}$/.test(value)) {
          fetchDeliveryCharge(value);
        }
      });
      pincodeField.addEventListener('blur', () => {
        const value = pincodeField.value.trim();
        if (value) fetchDeliveryCharge(value);
      });
    }
  }  
  initPaymentAccordion();
}


// ===== app.js =====
/**
 * Main Application Module
 * Handles UI rendering, navigation, modals, search, and scroll animations
 */

/** Current active category filter */
let activeCategory = 'all';

/** Current search query */
let searchQuery = '';

/** Currently viewed product in detail modal */
let currentProduct = null;

/** Selected size and quantity in product detail */
let selectedSize = '';
let selectedQuantity = 1;

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================

/**
 * Show a toast notification message
 * @param {string} message
 * @param {number} duration - Display duration in ms
 */
function showToast(message, duration = 3000) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => { toast.hidden = true; }, 300);
  }, duration);
}

// ==========================================
// PRODUCT GRID RENDERING
// ==========================================

let productsFetchSeq = 0;

/**
 * Render product cards in the grid.
 * Always fetches fresh live data and overwrites LIVE_PRODUCTS on every call.
 */
async function renderProducts() {
  const grid = document.getElementById('productGrid');
  const noResults = document.getElementById('noResults');
  if (!grid) return;

  const fetchSeq = ++productsFetchSeq;

  grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 2rem;">Loading premium collections...</div>';
  if (noResults) noResults.hidden = true;

  try {
    const response = await fetch(`${API_BASE_URL}/products`);
    if (!response.ok) throw new Error('Failed to fetch products');

    const data = await response.json();
    const freshProducts = Array.isArray(data) ? data : (data?.products || data?.items || []);

    // Discard stale responses when typing quickly.
    if (fetchSeq !== productsFetchSeq) return;

    // Always overwrite the live list to prevent ghost/removed products.
    LIVE_PRODUCTS = freshProducts;
  } catch (error) {
    console.error('Error fetching live products:', error);
    if (fetchSeq !== productsFetchSeq) return;
    LIVE_PRODUCTS = [];
    grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: red; padding: 2rem;">Unable to load items. Please try again later.</div>';
    if (noResults) noResults.hidden = true;
    return;
  }

  const products = filterProducts(activeCategory, searchQuery)
    .filter(p => getProductId(p));

  if (!products.length) {
    grid.innerHTML = '';
    if (noResults) noResults.hidden = false;
    return;
  }

  if (noResults) noResults.hidden = true;

  grid.innerHTML = products.map(product => {
    const productId = getProductId(product);
    const productIdStr = String(productId);
    const images = normalizeProductImages(product);
    const mainImage = images[0] || '';
    const sizes = normalizeProductSizes(product);
    const sizesList = sizes.join(', ');
    const categoryLabel = getCategoryLabel(product);

    return `
    <article class="product-card reveal" role="listitem" data-product-id="${productIdStr}">
      <div class="product-card__image-wrap">
        <img class="product-card__image" src="${mainImage}" alt="${product.name || ''}" loading="lazy">
        <span class="product-card__category">${categoryLabel}</span>
      </div>
      <div class="product-card__body">
        <h3 class="product-card__name">${product.name || ''}</h3>
        <p class="product-card__desc">${product.description || ''}</p>
        <p class="product-card__sizes">Sizes: ${sizesList}</p>
        <div class="product-card__footer">
          <span class="product-card__price">${formatPrice(product.price ?? 0)}</span>
          <button class="btn btn--secondary btn--sm"
            data-add-cart="${productIdStr}"
            data-product-name="${product.name || 'Item'}">
            Add to Cart
          </button>
        </div>
      </div>
    </article>
  `;
  }).join('');

  // Bind card click events
  grid.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-add-cart]')) return;
      openProductModal(card.dataset.productId);
    });
  });

  // Bind add-to-cart from card buttons (no reliance on cached object shape)
  grid.querySelectorAll('[data-add-cart]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const productId = btn.dataset.addCart;
      const name = btn.dataset.productName || 'Item';
      if (!productId) return;
      addToCart(productId, 1, name);
    });
  });

  observeRevealElements();
}

// ==========================================
// NEW ARRIVALS -> COLLECTIONS NAVIGATION
// ==========================================

/**
 * Take the user from a New Arrivals slide to the actual product inside the
 * Collections grid — not a popup. Resets any active category filter/search
 * that could otherwise hide the product, waits for the grid to re-render,
 * then scrolls to and briefly highlights the matching card.
 * @param {string} productId
 */
async function goToProductInCollections(productId) {
  if (!productId) return;

  // Reset the category filter to "All" so the product can't be hidden by
  // whatever tab was previously selected.
  const filters = document.getElementById('categoryFilters');
  const allBtn = filters?.querySelector('.category-filter[data-category="all"]');
  activeCategory = 'all';
  filters?.querySelectorAll('.category-filter').forEach(b => {
    b.classList.toggle('active', b === allBtn);
    b.setAttribute('aria-selected', b === allBtn);
  });

  // Clear any active search text so it can't filter the product out either.
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  if (searchInput) searchInput.value = '';
  searchQuery = '';
  if (searchClear) searchClear.hidden = true;

  // Re-render the grid against the reset filters, then find the card.
  await renderProducts();

  const card = document.querySelector(`#productGrid .product-card[data-product-id="${productId}"]`);

  const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-height'), 10) || 72;

  if (card) {
    const top = card.getBoundingClientRect().top + window.scrollY - offset - 16;
    window.scrollTo({ top, behavior: 'smooth' });

    card.classList.add('product-card--highlight');
    setTimeout(() => card.classList.remove('product-card--highlight'), 2200);
  } else {
    // Product wasn't found in the grid (e.g. removed/out of category data) —
    // fall back to at least landing on the Collections section instead of
    // doing nothing.
    const section = document.getElementById('collections');
    if (section) {
      const top = section.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  }
}


let newArrivalsTimer = null;
let newArrivalsIndex = 0;
let newArrivalsCount = 0;

/** Scroll the (swipeable) slider to the given slide index */
function goToNewArrivalSlide(index, smooth = true) {
  const slider = document.getElementById('newArrivalsSlider');
  if (!slider) return;
  newArrivalsIndex = index;
  slider.scrollTo({ left: index * slider.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
}

function stopNewArrivalsAutoSlide() {
  if (newArrivalsTimer) {
    clearInterval(newArrivalsTimer);
    newArrivalsTimer = null;
  }
}

function startNewArrivalsAutoSlide() {
  stopNewArrivalsAutoSlide();
  if (newArrivalsCount <= 1) return;
  newArrivalsTimer = setInterval(() => {
    goToNewArrivalSlide((newArrivalsIndex + 1) % newArrivalsCount);
  }, 3000);
}

/**
 * Fetch products, filter for isNewArrival, and render the New Arrivals
 * carousel in the hero's image slot. Shows a "new styles landing soon"
 * placeholder when there are none, a single static slide for exactly
 * one, and auto-advances every 3s (pausing on hover) for more than one.
 */
async function renderNewArrivals() {
  const frame = document.getElementById('heroVisualFrame');
  const slider = document.getElementById('newArrivalsSlider');
  const track = document.getElementById('newArrivalsTrack');
  const placeholder = document.getElementById('heroVisualPlaceholder');
  if (!frame || !track) return;

  stopNewArrivalsAutoSlide();

  try {
    const response = await fetch(`${API_BASE_URL}/products`);
    if (!response.ok) throw new Error('Failed to fetch products');

    const data = await response.json();
    const allProducts = Array.isArray(data) ? data : (data?.products || data?.items || []);
    const newArrivals = allProducts.filter(p => p && p.isNewArrival && getProductId(p));

    newArrivalsCount = newArrivals.length;

    if (!newArrivalsCount) {
      if (slider) slider.hidden = true;
      if (placeholder) placeholder.hidden = false;
      track.innerHTML = '';
      return;
    }

    if (placeholder) placeholder.hidden = true;
    if (slider) slider.hidden = false;

    track.innerHTML = newArrivals.map(product => {
      const productId = String(getProductId(product));
      const images = normalizeProductImages(product);
      const mainImage = images[0] || '';

      return `
      <div class="new-arrivals__slide" data-product-id="${productId}">
        <article class="product-card reveal">
          <div class="product-card__image-wrap">
            <img class="product-card__image" src="${mainImage}" alt="${product.name || ''}" loading="lazy">
            <span class="new-arrivals__badge">New</span>
          </div>
          <div class="product-card__body">
            <h3 class="product-card__name">${product.name || ''}</h3>
            <div class="product-card__footer">
              <span class="product-card__price">${formatPrice(product.price ?? 0)}</span>
            </div>
          </div>
        </article>
      </div>`;
    }).join('');

    track.querySelectorAll('.new-arrivals__slide').forEach(slide => {
      slide.addEventListener('click', () => goToProductInCollections(slide.dataset.productId));
    });

    goToNewArrivalSlide(0, false);
    startNewArrivalsAutoSlide();
    observeRevealElements();
  } catch (error) {
    console.error('Error fetching new arrivals:', error);
    if (slider) slider.hidden = true;
    if (placeholder) placeholder.hidden = false;
  }
}

// ==========================================
// PRODUCT DETAIL MODAL
// ==========================================

/**
 * Open product detail modal
 * @param {string} productId
 */
function openProductModal(productId) {
  const product = getProductById(productId);
  if (!product) return;
  const productImages = normalizeProductImages(product);
  const productSizes = normalizeProductSizes(product);
  const productPid = getProductId(product);
  if (!productPid) return;

  currentProduct = product;
  selectedSize = productSizes[0];
  selectedQuantity = 1;

  const detailEl = document.getElementById('productDetail');
  detailEl.innerHTML = `
    <div class="product-detail__gallery">
      <div class="product-detail__main-image">
        <img id="mainProductImage" src="${productImages[0] || ''}" alt="${product.name}">
      </div>
      ${productImages.length > 1 ? `
        <div class="product-detail__thumbs">
          ${productImages.map((img, i) => `
            <button class="product-detail__thumb ${i === 0 ? 'active' : ''}" data-thumb-index="${i}" aria-label="View image ${i + 1}">
              <img src="${img}" alt="${product.name} thumbnail ${i + 1}">
            </button>
          `).join('')}
        </div>
      ` : ''}
    </div>
    <div class="product-detail__info">
      <span class="product-detail__category">${getCategoryLabel(product)}</span>
      <h2 class="product-detail__title" id="productModalTitle">${product.name}</h2>
      <p class="product-detail__price">${formatPrice(product.price)}</p>
      <p class="product-detail__desc">${product.description}</p>

      <div>
        <p class="product-detail__sizes-label">Select Size</p>
        <div class="size-options" id="sizeOptions">
          ${productSizes.map(size => `
            <button class="size-option ${size === selectedSize ? 'selected' : ''}" data-size="${size}">${size}</button>
          `).join('')}
        </div>
      </div>

      <div>
        <p class="product-detail__qty-label">Quantity</p>
        <div class="quantity-selector">
          <button type="button" id="qtyDecrease" aria-label="Decrease quantity">−</button>
          <input type="number" id="qtyInput" value="1" min="1" max="10" readonly aria-label="Quantity">
          <button type="button" id="qtyIncrease" aria-label="Increase quantity">+</button>
        </div>
      </div>

      <div class="product-detail__actions">
        <button class="btn btn--primary" id="detailAddToCart">Add to Cart</button>
        <button class="btn btn--gold" id="detailBuyNow">Buy Now</button>
      </div>
    </div>
  `;

  // Thumbnail gallery
  detailEl.querySelectorAll('[data-thumb-index]').forEach(thumb => {
    thumb.addEventListener('click', () => {
      const index = parseInt(thumb.dataset.thumbIndex, 10);
      document.getElementById('mainProductImage').src = productImages[index];
      detailEl.querySelectorAll('.product-detail__thumb').forEach(t => t.classList.remove('active'));
      thumb.classList.add('active');
    });
  });

  // Size selection
  detailEl.querySelectorAll('.size-option').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedSize = btn.dataset.size;
      detailEl.querySelectorAll('.size-option').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  // Quantity controls
  document.getElementById('qtyDecrease')?.addEventListener('click', () => {
    if (selectedQuantity > 1) {
      selectedQuantity--;
      document.getElementById('qtyInput').value = selectedQuantity;
    }
  });

  document.getElementById('qtyIncrease')?.addEventListener('click', () => {
    if (selectedQuantity < 10) {
      selectedQuantity++;
      document.getElementById('qtyInput').value = selectedQuantity;
    }
  });

  // Add to Cart
  document.getElementById('detailAddToCart')?.addEventListener('click', () => {
    addToCart(String(productPid), selectedQuantity, product.name);
  });
  
  // Buy Now
  document.getElementById('detailBuyNow')?.addEventListener('click', () => {
    closeProductModal();
    buyNow(String(productPid), selectedQuantity, product.name);
  });


  const modal = document.getElementById('productModal');
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
}

/**
 * Close product detail modal
 */
function closeProductModal() {
  const modal = document.getElementById('productModal');
  modal.hidden = true;
  currentProduct = null;
  if (!isAnyModalOpen()) {
    document.body.style.overflow = '';
  }
}

// ==========================================
// MODAL MANAGEMENT
// ==========================================

/**
 * Close all modals
 */
function closeAllModals() {
  document.querySelectorAll('.modal').forEach(modal => {
    modal.hidden = true;
  });
  document.body.style.overflow = '';
}

/**
 * Initialize modal close handlers
 */
function initModals() {
  document.querySelectorAll('[data-close-modal]').forEach(el => {
    el.addEventListener('click', () => {
      const modal = el.closest('.modal');
      if (modal) {
        modal.hidden = true;
        if (!isAnyModalOpen()) {
          document.body.style.overflow = '';
        }
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals();
      closeCart();
    }
  });
}

// ==========================================
// NAVIGATION
// ==========================================

/**
 * Initialize smooth scroll navigation
 */
function initNavigation() {
  const header = document.getElementById('header');
  const nav = document.getElementById('nav');
  const navToggle = document.getElementById('navToggle');
  const navLinks = document.querySelectorAll('.nav__link');

  // Header scroll effect
  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 20);
    updateActiveNavLink();
  }, { passive: true });

  // Mobile nav toggle
  navToggle?.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('open');
    navToggle.classList.toggle('active', isOpen);
    navToggle.setAttribute('aria-expanded', isOpen);
  });

  // Smooth scroll for all anchor links
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', (e) => {
      const targetId = link.getAttribute('href');
      if (targetId === '#') return;
      const target = document.querySelector(targetId);
      if (target) {
        e.preventDefault();
        const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-height'), 10) || 72;
        const top = target.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({ top, behavior: 'smooth' });

        // Close mobile nav
        nav?.classList.remove('open');
        navToggle?.classList.remove('active');
        navToggle?.setAttribute('aria-expanded', 'false');
      }
    });
  });

  // Update active nav link on click
  navLinks.forEach(link => {
    link.addEventListener('click', () => {
      navLinks.forEach(l => l.classList.remove('active'));
      link.classList.add('active');
    });
  });
}

/**
 * Highlight active nav link based on scroll position
 */
function updateActiveNavLink() {
  const sections = ['home', 'collections', 'contact'];
  const headerHeight = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-height'), 10) || 72;
  let current = 'home';

  sections.forEach(id => {
    const section = document.getElementById(id);
    if (section) {
      const top = section.offsetTop - headerHeight - 100;
      if (window.scrollY >= top) {
        current = id;
      }
    }
  });

  document.querySelectorAll('.nav__link').forEach(link => {
    link.classList.toggle('active', link.dataset.section === current);
  });
}
// ==========================================
// SEARCH & FILTERS
// ==========================================
/**
 * Initialize search and category filter controls
 */
function initSearchAndFilters() {
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');

  let debounceTimer;

  searchInput?.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      searchQuery = searchInput.value;
      searchClear.hidden = !searchQuery;
      renderProducts();
    }, 250);
  });

  searchClear?.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    searchClear.hidden = true;
    renderProducts();
    searchInput.focus();
  });
}

/** Wire up click handling + active/aria state for whatever category-filter
    buttons currently exist in the DOM (the "All" button plus however many
    admin-managed category buttons were just rendered). */
function bindCategoryFilterButtons() {
  const filters = document.getElementById('categoryFilters');
  filters?.querySelectorAll('.category-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.category;
      filters.querySelectorAll('.category-filter').forEach(b => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', b === btn);
      });
      renderProducts();
    });
  });
}

/**
 * Fetch admin-managed categories and render them as filter tabs next to the
 * fixed "All" tab, so the Collections page always matches whatever
 * categories the admin has configured — no hardcoded category list here.
 */
async function initCategoryFilters() {
  const filters = document.getElementById('categoryFilters');
  if (!filters) return;

  try {
    const response = await fetch(`${API_BASE_URL}/categories`);
    if (!response.ok) throw new Error('Failed to fetch categories');
    const categories = await response.json();

    const buttonsHtml = (Array.isArray(categories) ? categories : [])
      .map(c => {
        const slug = c.slug || normalizeCategory(c.name);
        const label = c.name || slug;
        return `<button class="category-filter" data-category="${slug}" role="tab">${label}</button>`;
      })
      .join('');

    // Keep the existing "All" tab (and its active state) and append the
    // admin-managed categories after it.
    const allBtn = filters.querySelector('.category-filter[data-category="all"]');
    filters.innerHTML = (allBtn ? allBtn.outerHTML : '<button class="category-filter active" data-category="all" role="tab" aria-selected="true">All</button>') + buttonsHtml;
  } catch (error) {
    console.error('Error fetching categories:', error);
    // Fall back to whatever is already in the DOM (just "All") so the page
    // still works even if the categories endpoint is unreachable.
  }

  bindCategoryFilterButtons();
}
// ==========================================
// CONTACT FORM
// ==========================================

/**
 * Initialize contact form with validation
 */
function initContactForm() {
  const form = document.getElementById('contactForm');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    let valid = true;

    const fields = {
      contactName: { el: document.getElementById('contactName'), error: document.getElementById('contactNameError'), check: v => v.trim().length > 0, msg: 'Name is required' },
      contactEmail: { el: document.getElementById('contactEmail'), error: document.getElementById('contactEmailError'), check: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), msg: 'Valid email is required' },
      contactPhone: { el: document.getElementById('contactPhone'), error: document.getElementById('contactPhoneError'), check: v => /^[\d\s+\-()]{10,15}$/.test(v), msg: 'Valid phone number is required' },
      contactMessage: { el: document.getElementById('contactMessage'), error: document.getElementById('contactMessageError'), check: v => v.trim().length > 0, msg: 'Message is required' }
    };

    Object.values(fields).forEach(({ el, error, check, msg }) => {
      if (!check(el.value)) {
        error.textContent = msg;
        el.classList.add('error');
        valid = false;
      } else {
        error.textContent = '';
        el.classList.remove('error');
      }
    });
    if (!valid) return;

    // Future backend integration:
    // await fetch('/api/contact', { method: 'POST', body: new FormData(form) });

    const successEl = document.getElementById('contactFormSuccess');
    successEl.hidden = false;
    form.reset();
    showToast('Message sent successfully!');

    // Optionally open WhatsApp with the inquiry
    const name = fields.contactName.el.value;
    const message = fields.contactMessage.el.value;
    setTimeout(() => {
      openWhatsAppInquiry(`Hi, I'm ${name}. ${message}`);
    }, 1500);
  });

  form.querySelectorAll('input, textarea').forEach(field => {
    field.addEventListener('input', () => field.classList.remove('error'));
  });
}
// ==========================================
// SCROLL REVEAL ANIMATIONS
// ==========================================
/** Intersection Observer for reveal animations */
let revealObserver;

/** Pause New Arrivals auto-slide while the user is hovering it */
function initNewArrivalsHover() {
  const slider = document.getElementById('newArrivalsSlider');
  if (!slider) return;
  slider.addEventListener('mouseenter', stopNewArrivalsAutoSlide);
  slider.addEventListener('mouseleave', startNewArrivalsAutoSlide);

  // Swipe support: pause auto-slide while the finger is down, keep the
  // current index in sync with where the user swiped to, then resume.
  let resumeTimer = null;
  const pauseThenResume = () => {
    stopNewArrivalsAutoSlide();
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(startNewArrivalsAutoSlide, 5000);
  };
  slider.addEventListener('touchstart', pauseThenResume, { passive: true });
  slider.addEventListener('wheel', pauseThenResume, { passive: true });
  slider.addEventListener('scroll', () => {
    if (!slider.clientWidth) return;
    newArrivalsIndex = Math.round(slider.scrollLeft / slider.clientWidth);
  }, { passive: true });
}

/**
 * Observe elements with .reveal class for scroll animations
 */
function observeRevealElements() {
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  }

  document.querySelectorAll('.reveal:not(.visible)').forEach(el => {
    revealObserver.observe(el);
  });
}
// ==========================================
// APP INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initModals();
  initCart();
  initCheckout();
  initWhatsApp();
  initSearchAndFilters();
  initCategoryFilters();
  initContactForm();
  initNewArrivalsHover();
  renderProducts();
  renderNewArrivals();
  initMyOrdersPage();
  observeRevealElements();
});

// ===== my-orders.js =====
/**
 * "My Orders" section — lists the orders placed from this browser
 * (matched server-side by the guest session cookie). Online orders only
 * show up once Razorpay has confirmed the payment.
 */
const ORDER_STATUS_STEPS = ['order_placed', 'processing', 'shipped', 'delivered'];
const ORDER_STATUS_LABELS = {
  order_placed: 'Order Placed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function formatOrderDate(value, withYear = true) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const opts = { day: 'numeric', month: 'short' };
  if (withYear) opts.year = 'numeric';
  return d.toLocaleDateString('en-IN', opts);
}

function renderOrderCard(order) {
  const status = order.orderStatus || 'order_placed';
  const isCancelled = status === 'cancelled';
  const isDelivered = status === 'delivered';
  const stepIndex = Math.max(0, ORDER_STATUS_STEPS.indexOf(status));
  const paid = order.paymentStatus === 'paid';
  const paymentText = paid
    ? 'Paid online'
    : (order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Payment pending');

  let deliveryText;
  if (isCancelled) {
    deliveryText = 'This order was cancelled';
  } else if (isDelivered) {
    deliveryText = 'Delivered';
  } else {
    const from = formatOrderDate(order.deliveryFrom, false);
    const by = formatOrderDate(order.deliveryBy);
    deliveryText = `Arriving between ${from} – ${by}`;
  }

  const itemsHtml = (order.items || []).map(item => `
      <li class="order-item">
        <img class="order-item__img" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy"
             onerror="this.style.visibility='hidden'">
        <div class="order-item__info">
          <p class="order-item__name">${escapeHtml(item.name)}</p>
          <p class="order-item__meta">Qty ${Number(item.quantity) || 1} · ${formatPrice(item.price)}</p>
        </div>
        <p class="order-item__price">${formatPrice(item.subtotal ?? (item.price * item.quantity))}</p>
      </li>`).join('');

  const stepsHtml = isCancelled ? '' : `
      <ol class="order-steps" aria-label="Order progress">
        ${ORDER_STATUS_STEPS.map((s, i) => `
          <li class="order-steps__step${i <= stepIndex ? ' is-done' : ''}${i === stepIndex ? ' is-current' : ''}">
            <span class="order-steps__dot" aria-hidden="true"></span>
            <span class="order-steps__label">${ORDER_STATUS_LABELS[s]}</span>
          </li>`).join('')}
      </ol>`;

  return `
    <article class="order-card${isCancelled ? ' order-card--cancelled' : ''}">
      <header class="order-card__head">
        <div>
          <p class="order-card__number">Order #${escapeHtml(order.orderNumber)}</p>
          <p class="order-card__date">Placed on ${formatOrderDate(order.createdAt)}</p>
        </div>
        <span class="order-card__badge order-card__badge--${escapeHtml(status)}">${ORDER_STATUS_LABELS[status] || escapeHtml(status)}</span>
      </header>

      <div class="order-card__delivery">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7V8z"/>
          <circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
        </svg>
        <span>${deliveryText}${order.city && !isCancelled && !isDelivered ? ` · to ${escapeHtml(order.city)}` : ''}</span>
      </div>

      ${stepsHtml}

      <ul class="order-card__items">${itemsHtml}</ul>

      <footer class="order-card__foot">
        <span class="order-card__payment">${paymentText}</span>
        <span class="order-card__total">Total <strong>${formatPrice(order.grandTotal)}</strong></span>
      </footer>
    </article>`;
}

async function loadMyOrders() {
  const list = document.getElementById('ordersList');
  if (!list) return;
  list.innerHTML = '<p class="orders-empty">Loading your orders...</p>';

  try {
    const res = await fetch(`${API_BASE_URL}/my-orders`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to load orders');
    const orders = await res.json();

    if (!Array.isArray(orders) || orders.length === 0) {
      list.innerHTML = `
        <div class="orders-empty">
          <p>You haven't placed any orders yet.</p>
          <a href="#collections" class="btn btn--gold">Start Shopping</a>
        </div>`;
      return;
    }

    list.innerHTML = orders.map(renderOrderCard).join('');
  } catch (err) {
    console.error('Could not load orders:', err);
    list.innerHTML = '<p class="orders-empty">Could not load your orders right now. Please try again in a moment.</p>';
  }
}

/**
 * My Orders opens as its own full-screen page from the menu only — it is not
 * part of the scrolling Home → Collections → Contact flow. Uses the
 * #my-orders hash so the phone's Back button closes it.
 */
let ordersOpenedViaPush = false;

function setOrdersPageVisible(visible) {
  const page = document.getElementById('ordersPage');
  if (!page) return;
  if (visible === !page.hidden) return;
  page.hidden = !visible;
  document.body.classList.toggle('orders-page-open', visible);
  if (visible) {
    page.scrollTop = 0;
    loadMyOrders();
    document.getElementById('ordersPageClose')?.focus({ preventScroll: true });
  }
}

function openMyOrdersPage() {
  if (location.hash !== '#my-orders') {
    ordersOpenedViaPush = true;
    location.hash = 'my-orders';
  } else {
    setOrdersPageVisible(true);
  }
}

function closeMyOrdersPage() {
  if (location.hash === '#my-orders') {
    if (ordersOpenedViaPush) {
      history.back();
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      setOrdersPageVisible(false);
    }
  } else {
    setOrdersPageVisible(false);
  }
  ordersOpenedViaPush = false;
}

function initMyOrdersPage() {
  const link = document.getElementById('myOrdersLink');
  const nav = document.getElementById('nav');
  const navToggle = document.getElementById('navToggle');

  link?.addEventListener('click', (e) => {
    e.preventDefault();
    nav?.classList.remove('open');
    navToggle?.classList.remove('active');
    navToggle?.setAttribute('aria-expanded', 'false');
    link.classList.remove('active');
    openMyOrdersPage();
  });

  document.getElementById('ordersPageClose')?.addEventListener('click', closeMyOrdersPage);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.getElementById('ordersPage')?.hidden) closeMyOrdersPage();
  });

  // "Start Shopping" inside the page: close it, then go to Collections
  document.getElementById('ordersList')?.addEventListener('click', (e) => {
    const a = e.target.closest('a[href="#collections"]');
    if (!a) return;
    e.preventDefault();
    closeMyOrdersPage();
    setTimeout(() => {
      const target = document.getElementById('collections');
      const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-height'), 10) || 72;
      if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
    }, 50);
  });

  window.addEventListener('hashchange', () => {
    setOrdersPageVisible(location.hash === '#my-orders');
  });

  if (location.hash === '#my-orders') setOrdersPageVisible(true);
}
