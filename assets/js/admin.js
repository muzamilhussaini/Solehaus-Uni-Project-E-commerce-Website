/* ============================================================
   SoleHaus — admin console application
   ============================================================ */
(function () {
  'use strict';

  const S = window.Store;
  S.init();

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const money = S.money;
  const esc = S.esc;

  const IMAGES = [
    ['Aurora Runner (cream)', 'assets/images/shoe-aurora.png'],
    ['Velocity Pro (black/volt)', 'assets/images/shoe-velocity.png'],
    ['Court Legend (red/white)', 'assets/images/shoe-court.png'],
    ['Oxford No.7 (brown leather)', 'assets/images/shoe-oxford.png'],
    ['Chelsea Crepe (tan suede)', 'assets/images/shoe-chelsea.png'],
    ['Cloud Low (white)', 'assets/images/shoe-cloud.png'],
    ['Terra Trail (olive)', 'assets/images/shoe-terra.png'],
    ['Drift Canvas (navy)', 'assets/images/shoe-drift.png'],
    ['Hero campaign shot', 'assets/images/hero-sneaker.png']
  ];

  const VIEWS = {
    dashboard: ['Overview', 'Dashboard'],
    products: ['Catalog', 'Products'],
    orders: ['Sales', 'Orders'],
    customers: ['People', 'Customers'],
    messages: ['Inbox', 'Messages']
  };

  const state = {
    view: 'dashboard',
    orderFilter: 'All',
    openOrderId: null
  };

  /* ---------- helpers ---------- */
  function toast(message, type) {
    const box = $('#adminToasts');
    if (!box) return;
    const el = document.createElement('div');
    const kind = type || 'success';
    el.className = 'toast is-' + kind;
    const icon = kind === 'error' ? 'i-close' : kind === 'info' ? 'i-message' : 'i-check';
    el.innerHTML = '<svg class="icon"><use href="#' + icon + '"></use></svg><span>' + esc(message) + '</span>';
    box.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('is-leaving');
      window.setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  function fmtDate(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function fmtDateTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function statusClass(status) {
    return 'is-' + String(status || '').toLowerCase().replace(/\s+/g, '-');
  }

  function statusPill(status) {
    return '<span class="status ' + statusClass(status) + '">' + esc(status) + '</span>';
  }

  function paymentLabel(payment) {
    return payment === 'bank' ? 'Bank transfer' : 'Cash on delivery';
  }

  function initials(name) {
    return String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
  }

  function statusOptions(current) {
    return S.ORDER_STATUSES.map((s) => (
      '<option value="' + esc(s) + '"' + (s === current ? ' selected' : '') + '>' + esc(s) + '</option>'
    )).join('');
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function shrinkImage(file) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const img = await loadImage(dataUrl);
    const max = 760;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f4efe6';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  /* ---------- login / shell ---------- */
  const loginScreen = $('#adminLogin');
  const app = $('#adminApp');

  function showLogin() {
    loginScreen.hidden = false;
    app.hidden = true;
    window.scrollTo({ top: 0 });
  }

  function showApp() {
    loginScreen.hidden = true;
    app.hidden = false;
    setView(state.view || 'dashboard');
  }

  $('#adminLoginForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    const data = new FormData(form);
    const error = $('#adminLoginError');
    error.textContent = '';
    if (S.adminLogin(data.get('username'), data.get('password'))) {
      form.reset();
      showApp();
      toast('Signed in — welcome back, Muzamil.');
    } else {
      error.textContent = 'Invalid username or password.';
      form.querySelector('input[name="password"]').select();
    }
  });

  $('#adminLogout').addEventListener('click', () => {
    S.adminLogout();
    closeSidebar();
    closeAdminModal();
    showLogin();
    toast('Signed out of the console.', 'info');
  });

  if (S.isAdmin()) showApp();
  else showLogin();

  /* ---------- sidebar ---------- */
  function openSidebar() {
    $('#adminSidebar').classList.add('is-open');
    $('#sidebarScrim').hidden = false;
  }

  function closeSidebar() {
    $('#adminSidebar').classList.remove('is-open');
    $('#sidebarScrim').hidden = true;
  }

  $('#adminMenuBtn').addEventListener('click', () => {
    if ($('#adminSidebar').classList.contains('is-open')) closeSidebar();
    else openSidebar();
  });

  $('#sidebarScrim').addEventListener('click', closeSidebar);

  $$('.admin-nav-item[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  function refreshCounts() {
    const activeOrders = S.getOrders().filter((o) => o.status === 'Pending payment' || o.status === 'Processing').length;
    const unread = S.getMessages().filter((m) => !m.read).length;

    [['#ordersNavCount', activeOrders], ['#messagesNavCount', unread]].forEach(([sel, count]) => {
      const el = $(sel);
      if (!el) return;
      el.textContent = count;
      el.hidden = count === 0;
    });
  }

  /* ---------- views ---------- */
  function setView(view) {
    state.view = VIEWS[view] ? view : 'dashboard';
    $$('.admin-nav-item[data-view]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === state.view);
    });
    const meta = VIEWS[state.view];
    $('#viewEyebrow').textContent = meta[0];
    $('#viewTitle').textContent = meta[1];
    document.title = 'SoleHaus Admin — ' + meta[1];
    renderView();
    refreshCounts();
    closeSidebar();
    window.scrollTo({ top: 0 });
  }

  function renderView() {
    const content = $('#adminContent');
    if (!content) return;
    if (state.view === 'products') content.innerHTML = productsView();
    else if (state.view === 'orders') content.innerHTML = ordersView();
    else if (state.view === 'customers') content.innerHTML = customersView();
    else if (state.view === 'messages') content.innerHTML = messagesView();
    else content.innerHTML = dashboardView();
  }

  function kpi(label, value, note, icon, accent) {
    return (
      '<article class="kpi-card">' +
        '<div class="kpi-top"><span>' + esc(label) + '</span>' +
          '<span class="kpi-icon' + (accent ? ' accent' : '') + '"><svg class="icon"><use href="#i-' + icon + '"></use></svg></span>' +
        '</div>' +
        '<strong>' + esc(value) + '</strong>' +
        '<p>' + esc(note) + '</p>' +
      '</article>'
    );
  }

  function dashboardView() {
    const orders = S.getOrders();
    const products = S.getProducts();
    const users = S.getUsers();
    const messages = S.getMessages();

    const active = orders.filter((o) => o.status !== 'Cancelled');
    const revenue = active.reduce((sum, o) => sum + o.total, 0);
    const pendingPay = orders.filter((o) => o.status === 'Pending payment').length;
    const lowStock = products.filter((p) => p.stock <= 5).sort((a, b) => a.stock - b.stock);

    const sold = {};
    active.forEach((o) => o.items.forEach((item) => {
      sold[item.name] = (sold[item.name] || 0) + item.qty;
    }));
    const top = Object.entries(sold).sort((a, b) => b[1] - a[1]).slice(0, 4);

    const recentRows = orders.slice(0, 6).map((o) => (
      '<tr>' +
        '<td><strong class="mono">' + esc(o.id) + '</strong></td>' +
        '<td><span class="cell-name">' + esc(o.customer.name) + '</span><span class="cell-sub">' + esc(o.customer.city || '') + '</span></td>' +
        '<td class="muted">' + fmtDate(o.createdAt) + '</td>' +
        '<td class="num">' + money(o.total) + '</td>' +
        '<td>' + statusPill(o.status) + '</td>' +
      '</tr>'
    )).join('');

    return (
      '<section class="kpi-grid">' +
        kpi('Total revenue', money(revenue), active.length + ' active orders', 'chart', true) +
        kpi('Orders', String(orders.length), pendingPay ? pendingPay + ' awaiting payment' : 'All payments settled', 'cart') +
        kpi('Customers', String(users.length), 'registered accounts', 'users') +
        kpi('Products', String(products.length), lowStock.length ? lowStock.length + ' low on stock' : 'Stock levels healthy', 'box') +
      '</section>' +
      '<div class="dash-grid">' +
        '<section class="admin-panel">' +
          '<div class="panel-head"><div><h2>Recent orders</h2><p>Latest activity across the store</p></div>' +
            '<button type="button" class="ghost-link" data-goto="orders">View all</button></div>' +
          '<div class="table-wrap"><table class="admin-table">' +
            '<thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>' +
            '<tbody>' + (orders.length ? recentRows : '<tr><td colspan="5" class="table-empty">No orders yet. Share your storefront to get the first one.</td></tr>') + '</tbody>' +
          '</table></div>' +
        '</section>' +
        '<div class="dash-col">' +
          '<section class="admin-panel">' +
            '<div class="panel-head"><h2>Top sellers</h2></div>' +
            '<ul class="rank-list">' +
              (top.length
                ? top.map(([name, qty], i) => (
                    '<li><span class="rank">0' + (i + 1) + '</span><span class="rank-name">' + esc(name) + '</span><strong>' + qty + ' sold</strong></li>'
                  )).join('')
                : '<li class="list-empty">No sales recorded yet.</li>') +
            '</ul>' +
          '</section>' +
          '<section class="admin-panel">' +
            '<div class="panel-head"><h2>Low stock</h2><button type="button" class="ghost-link" data-goto="products">Manage</button></div>' +
            '<ul class="stock-list">' +
              (lowStock.length
                ? lowStock.map((p) => (
                    '<li><img src="' + esc(p.image) + '" alt=""><div><strong>' + esc(p.name) + '</strong><span>EU 39–45</span></div>' +
                    '<span class="stock-chip' + (p.stock === 0 ? ' out' : ' low') + '">' + p.stock + ' left</span></li>'
                  )).join('')
                : '<li class="list-empty">Every product is well stocked.</li>') +
            '</ul>' +
          '</section>' +
        '</div>' +
      '</div>'
    );
  }

  function productsView() {
    const products = S.getProducts();

    const rows = products.map((p) => {
      const search = (p.name + ' ' + p.brand + ' ' + p.category).toLowerCase();
      const stockClass = p.stock === 0 ? 'out' : p.stock <= 5 ? 'low' : 'ok';
      return (
        '<tr data-search="' + esc(search) + '">' +
          '<td><div class="product-cell"><img src="' + esc(p.image) + '" alt="">' +
            '<div><strong>' + esc(p.name) + '</strong><span>' + esc(p.brand) + ' · ' + esc(p.category) + '</span></div>' +
          '</div></td>' +
          '<td><strong>' + money(p.price) + '</strong>' +
            (p.oldPrice && p.oldPrice > p.price ? '<span class="cell-sub">was ' + money(p.oldPrice) + '</span>' : '') + '</td>' +
          '<td><span class="stock-chip ' + stockClass + '">' + p.stock + ' in stock</span></td>' +
          '<td>' + (p.badge ? '<span class="badge-chip">' + esc(p.badge) + '</span>' : '<span class="muted">—</span>') + '</td>' +
          '<td class="align-right"><div class="row-actions">' +
            '<button type="button" class="act-btn" data-action="edit-product" data-id="' + p.id + '" aria-label="Edit ' + esc(p.name) + '">' +
              '<svg class="icon"><use href="#i-edit"></use></svg></button>' +
            '<button type="button" class="act-btn danger" data-action="delete-product" data-id="' + p.id + '" aria-label="Delete ' + esc(p.name) + '">' +
              '<svg class="icon"><use href="#i-trash"></use></svg></button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="admin-toolbar">' +
        '<label class="admin-search"><svg class="icon"><use href="#i-search"></use></svg>' +
          '<input type="search" id="adminProductSearch" placeholder="Search by name, brand or category…" aria-label="Search products">' +
        '</label>' +
        '<button type="button" class="admin-btn primary" data-action="new-product">' +
          '<svg class="icon"><use href="#i-plus"></use></svg>Add product</button>' +
      '</div>' +
      '<section class="admin-panel flush">' +
        '<div class="table-wrap"><table class="admin-table">' +
          '<thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Badge</th><th class="align-right">Actions</th></tr></thead>' +
          '<tbody>' +
            (rows || '<tr><td colspan="5" class="table-empty">No products yet. Add your first pair.</td></tr>') +
            '<tr id="productEmptyRow" hidden><td colspan="5" class="table-empty">No products match that search.</td></tr>' +
          '</tbody>' +
        '</table></div>' +
      '</section>' +
      '<p class="table-note">Products are stored in this browser\'s local storage. Catalog changes appear on the storefront instantly.</p>'
    );
  }

  function ordersView() {
    const orders = S.getOrders();
    const filters = ['All'].concat(S.ORDER_STATUSES);
    const counts = {};
    S.ORDER_STATUSES.forEach((s) => { counts[s] = orders.filter((o) => o.status === s).length; });
    counts.All = orders.length;

    const chips = filters.map((status) => (
      '<button type="button" class="filter-chip' + (state.orderFilter === status ? ' is-active' : '') +
      '" data-action="order-filter" data-status="' + esc(status) + '">' + esc(status) +
      ' <span>' + (counts[status] || 0) + '</span></button>'
    )).join('');

    const filtered = state.orderFilter === 'All' ? orders : orders.filter((o) => o.status === state.orderFilter);

    const rows = filtered.map((o) => {
      const count = o.items.reduce((n, i) => n + i.qty, 0);
      return (
        '<tr>' +
          '<td><strong class="mono">' + esc(o.id) + '</strong><span class="cell-sub">' + fmtDate(o.createdAt) + '</span></td>' +
          '<td><span class="cell-name">' + esc(o.customer.name) + '</span><span class="cell-sub">' + esc(o.customer.city || '—') + '</span></td>' +
          '<td>' + count + ' item(s)</td>' +
          '<td class="num"><strong>' + money(o.total) + '</strong></td>' +
          '<td><span class="pay-chip">' + paymentLabel(o.payment) + '</span>' +
            (o.paymentRef ? '<span class="cell-sub mono">' + esc(o.paymentRef) + '</span>' : '') + '</td>' +
          '<td><select class="status-select" data-action="order-status" data-id="' + esc(o.id) + '">' + statusOptions(o.status) + '</select></td>' +
          '<td class="align-right"><button type="button" class="act-btn" data-action="view-order" data-id="' + esc(o.id) + '" aria-label="View order ' + esc(o.id) + '">' +
            '<svg class="icon"><use href="#i-eye"></use></svg></button></td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="admin-toolbar wrap">' +
        '<div class="filter-chips">' + chips + '</div>' +
      '</div>' +
      '<section class="admin-panel flush">' +
        '<div class="table-wrap"><table class="admin-table">' +
          '<thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th></th></tr></thead>' +
          '<tbody>' +
            (rows || '<tr><td colspan="7" class="table-empty">' +
              (orders.length ? 'No orders with this status.' : 'No orders yet. Orders placed on the storefront will appear here.') +
              '</td></tr>') +
          '</tbody>' +
        '</table></div>' +
      '</section>' +
      '<p class="table-note">Bank-transfer orders start as “Pending payment”. Update the status once you verify the transfer.</p>'
    );
  }

  function customersView() {
    const users = S.getUsers();
    const orders = S.getOrders();

    const rows = users.map((u) => {
      const mine = orders.filter((o) => o.userId === u.id);
      const spent = mine.filter((o) => o.status !== 'Cancelled').reduce((sum, o) => sum + o.total, 0);
      return (
        '<tr>' +
          '<td><div class="customer-cell"><span class="mini-avatar">' + esc(initials(u.name)) + '</span>' +
            '<div><strong>' + esc(u.name) + '</strong><span>' + esc(u.email) + '</span></div></div></td>' +
          '<td class="muted">' + fmtDate(u.createdAt) + '</td>' +
          '<td>' + mine.length + '</td>' +
          '<td class="num"><strong>' + money(spent) + '</strong></td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<section class="admin-panel flush">' +
        '<div class="panel-head padded"><div><h2>Registered customers</h2><p>Accounts created on the storefront</p></div>' +
          '<span class="count-chip">' + users.length + ' total</span></div>' +
        '<div class="table-wrap"><table class="admin-table">' +
          '<thead><tr><th>Customer</th><th>Joined</th><th>Orders</th><th>Total spent</th></tr></thead>' +
          '<tbody>' + (rows || '<tr><td colspan="4" class="table-empty">No customers yet. Accounts created at checkout will appear here.</td></tr>') + '</tbody>' +
        '</table></div>' +
      '</section>' +
      '<p class="table-note">Customer passwords are salted and hashed before being stored — the console never shows them.</p>'
    );
  }

  function messagesView() {
    const messages = S.getMessages();
    const unread = messages.filter((m) => !m.read).length;

    const cards = messages.map((m) => (
      '<article class="msg-card' + (m.read ? '' : ' is-unread') + '">' +
        '<div class="msg-head">' +
          '<div class="msg-from">' +
            '<span class="msg-type' + (m.type === 'newsletter' ? ' newsletter' : '') + '">' + (m.type === 'newsletter' ? 'Newsletter' : 'Contact') + '</span>' +
            '<strong>' + esc(m.name || 'Newsletter subscriber') + '</strong>' +
            '<a href="mailto:' + esc(m.email) + '">' + esc(m.email) + '</a>' +
          '</div>' +
          '<span class="msg-time">' + fmtDateTime(m.createdAt) + '</span>' +
        '</div>' +
        (m.subject ? '<p class="msg-subject">' + esc(m.subject) + '</p>' : '') +
        '<p class="msg-body">' + esc(m.message) + '</p>' +
        '<div class="msg-actions">' +
          '<button type="button" data-action="msg-read" data-id="' + esc(m.id) + '" data-read="' + (m.read ? 'false' : 'true') + '">' +
            (m.read ? 'Mark unread' : 'Mark read') + '</button>' +
          '<a href="mailto:' + esc(m.email) + '">Reply</a>' +
          '<button type="button" class="danger" data-action="msg-delete" data-id="' + esc(m.id) + '">Delete</button>' +
        '</div>' +
      '</article>'
    )).join('');

    return (
      '<div class="admin-toolbar">' +
        '<div class="inbox-meta"><strong>Conversations</strong><span>' + unread + ' unread of ' + messages.length + '</span></div>' +
      '</div>' +
      '<div class="msg-list">' + (cards || '<div class="panel-empty-lg">Inbox zero. Contact-form messages and newsletter signups land here.</div>') + '</div>'
    );
  }

  /* ---------- admin modal ---------- */
  function openAdminModal(html) {
    $('#adminModalPanel').innerHTML = html;
    $('#adminModal').hidden = false;
    document.body.classList.add('no-scroll');
  }

  function closeAdminModal() {
    $('#adminModal').hidden = true;
    document.body.classList.remove('no-scroll');
    state.openOrderId = null;
  }

  $('#adminModal').addEventListener('click', (event) => {
    if (event.target.closest('[data-close-modal]')) closeAdminModal();
  });

  /* ---------- product form ---------- */
  function openProductForm(id) {
    const product = id ? S.getProduct(id) : null;
    const categories = S.getCategories().filter((c) => c !== 'All');
    if (product && !categories.includes(product.category)) categories.push(product.category);

    const currentImage = product ? product.image : IMAGES[0][1];
    const libraryHas = IMAGES.some(([, src]) => src === currentImage);
    const imageOptions = IMAGES.map(([label, src]) => (
      '<option value="' + esc(src) + '"' + (src === currentImage ? ' selected' : '') + '>' + esc(label) + '</option>'
    )).join('') + (libraryHas ? '' : '<option value="' + esc(currentImage) + '" selected>Current image</option>');

    const sizes = (product && product.sizes ? product.sizes : S.DEFAULT_SIZES).join(',');

    openAdminModal(
      '<div class="admin-modal-head">' +
        '<div><p class="eyebrow">' + (product ? 'Edit product' : 'New product') + '</p>' +
          '<h2>' + (product ? esc(product.name) : 'Add to the catalog') + '</h2></div>' +
        '<button type="button" class="icon-btn" data-close-modal aria-label="Close">' +
          '<svg class="icon"><use href="#i-close"></use></svg></button>' +
      '</div>' +
      '<form id="productForm" data-id="' + (product ? product.id : '') + '">' +
        '<div class="form-grid">' +
          '<label class="field span-2"><span>Product name</span><input name="name" required value="' + esc(product ? product.name : '') + '" placeholder="e.g. Aurora Runner 3"></label>' +
          '<label class="field"><span>Brand</span><input name="brand" value="' + esc(product ? product.brand : 'SoleHaus') + '"></label>' +
          '<label class="field"><span>Category</span><input name="category" list="categoryList" required value="' + esc(product ? product.category : 'Sneakers') + '">' +
            '<datalist id="categoryList">' + categories.map((c) => '<option value="' + esc(c) + '"></option>').join('') + '</datalist></label>' +
          '<label class="field"><span>Price (Rs)</span><input type="number" name="price" min="0" step="100" required value="' + (product ? product.price : '') + '" placeholder="0"></label>' +
          '<label class="field"><span>Compare-at price (Rs)</span><input type="number" name="oldPrice" min="0" step="100" value="' + (product && product.oldPrice ? product.oldPrice : '') + '" placeholder="Optional"></label>' +
          '<label class="field"><span>Stock (pairs)</span><input type="number" name="stock" min="0" step="1" required value="' + (product ? product.stock : 10) + '"></label>' +
          '<label class="field"><span>Badge</span><select name="badge">' +
            ['', 'New', 'Best seller', 'Limited', 'Sale'].map((b) => (
              '<option value="' + b + '"' + (product && product.badge === b ? ' selected' : '') + '>' + (b || 'None') + '</option>'
            )).join('') +
          '</select></label>' +
          '<label class="field span-2"><span>Available sizes (comma separated)</span><input name="sizes" value="' + esc(sizes) + '"></label>' +
          '<label class="field span-2"><span>Description</span><textarea name="desc" rows="3" placeholder="What makes this pair special?">' + esc(product ? product.desc : '') + '</textarea></label>' +
          '<div class="field span-2"><span>Product photo</span>' +
            '<div class="image-picker">' +
              '<div class="image-preview"><img id="imagePreview" src="' + esc(currentImage) + '" alt=""></div>' +
              '<div class="image-picker-controls">' +
                '<label class="field"><span>Pick from library</span><select id="imageLibrary">' + imageOptions + '</select></label>' +
                '<label class="field"><span>Or upload a new photo</span><input type="file" id="imageUpload" accept="image/png,image/jpeg,image/webp"></label>' +
                '<p class="hint">Square images look best on the storefront. Large uploads are resized automatically.</p>' +
              '</div>' +
            '</div>' +
            '<input type="hidden" name="image" id="imageValue" value="' + esc(currentImage) + '">' +
          '</div>' +
        '</div>' +
        '<div class="admin-modal-actions">' +
          '<button type="button" class="admin-btn ghost" data-close-modal>Cancel</button>' +
          '<button type="submit" class="admin-btn primary">' + (product ? 'Save changes' : 'Add product') + '</button>' +
        '</div>' +
      '</form>'
    );

    const library = $('#imageLibrary');
    if (library) {
      library.addEventListener('change', () => {
        $('#imageValue').value = library.value;
        $('#imagePreview').src = library.value;
      });
    }

    const upload = $('#imageUpload');
    if (upload) {
      upload.addEventListener('change', async () => {
        const file = upload.files && upload.files[0];
        if (!file) return;
        if (file.size > 8 * 1024 * 1024) {
          toast('That file is over 8 MB. Pick a smaller image.', 'error');
          upload.value = '';
          return;
        }
        try {
          const dataUrl = await shrinkImage(file);
          $('#imageValue').value = dataUrl;
          $('#imagePreview').src = dataUrl;
        } catch (err) {
          toast('Could not read that image. Try a different file.', 'error');
        }
      });
    }
  }

  /* ---------- order view ---------- */
  function openOrderView(id) {
    const order = S.getOrders().find((o) => o.id === id);
    if (!order) {
      toast('Order not found.', 'error');
      return;
    }
    state.openOrderId = id;
    const itemRows = order.items.map((item) => (
      '<tr>' +
        '<td><div class="product-cell"><img src="' + esc(item.image) + '" alt=""><div><strong>' + esc(item.name) + '</strong><span>EU ' + item.size + ' · ' + esc(item.brand) + '</span></div></div></td>' +
        '<td>' + item.qty + '</td>' +
        '<td class="num">' + money(item.price) + '</td>' +
        '<td class="num"><strong>' + money(item.price * item.qty) + '</strong></td>' +
      '</tr>'
    )).join('');

    openAdminModal(
      '<div class="admin-modal-head">' +
        '<div><p class="eyebrow">Order details</p><h2 class="mono">' + esc(order.id) + '</h2></div>' +
        '<div class="head-actions">' + statusPill(order.status) +
          '<button type="button" class="icon-btn" data-close-modal aria-label="Close"><svg class="icon"><use href="#i-close"></use></svg></button>' +
        '</div>' +
      '</div>' +
      '<div class="ov-grid">' +
        '<div class="ov-block"><span>Customer</span><strong>' + esc(order.customer.name) + '</strong>' +
          '<p>' + esc(order.customer.phone) + '</p><p>' + esc(order.customer.email) + '</p></div>' +
        '<div class="ov-block"><span>Deliver to</span><strong>' + esc(order.customer.city) + '</strong>' +
          '<p>' + esc(order.customer.address) + (order.customer.postal ? ', ' + esc(order.customer.postal) : '') + '</p></div>' +
        '<div class="ov-block"><span>Payment</span><strong>' + paymentLabel(order.payment) + '</strong>' +
          '<p>' + (order.paymentRef ? 'T-ID: ' + esc(order.paymentRef) : (order.payment === 'bank' ? 'Reference pending' : 'Cash at doorstep')) + '</p></div>' +
        '<div class="ov-block"><span>Placed</span><strong>' + fmtDate(order.createdAt) + '</strong><p>' + fmtDateTime(order.createdAt) + '</p></div>' +
      '</div>' +
      (order.customer.notes ? '<div class="ov-note"><span>Delivery notes</span><p>' + esc(order.customer.notes) + '</p></div>' : '') +
      '<div class="table-wrap ov-table"><table class="admin-table">' +
        '<thead><tr><th>Item</th><th>Qty</th><th>Price</th><th class="num">Total</th></tr></thead>' +
        '<tbody>' + itemRows + '</tbody>' +
      '</table></div>' +
      '<div class="ov-totals">' +
        '<div><span>Subtotal</span><strong>' + money(order.subtotal) + '</strong></div>' +
        '<div><span>Shipping</span><strong>' + (order.shipping === 0 ? 'Free' : money(order.shipping)) + '</strong></div>' +
        '<div class="grand"><span>Total</span><strong>' + money(order.total) + '</strong></div>' +
      '</div>' +
      '<div class="admin-modal-actions">' +
        '<label class="field inline"><span>Update status</span><select class="status-select" data-action="order-status" data-id="' + esc(order.id) + '">' + statusOptions(order.status) + '</select></label>' +
        '<button type="button" class="admin-btn ghost" data-close-modal>Close</button>' +
      '</div>'
    );
  }

  /* ---------- actions ---------- */
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action], [data-goto]');
    if (!el) return;

    if (el.dataset.goto) {
      setView(el.dataset.goto);
      return;
    }

    const action = el.dataset.action;

    if (action === 'new-product') {
      openProductForm(null);
    } else if (action === 'edit-product') {
      openProductForm(el.dataset.id);
    } else if (action === 'delete-product') {
      const product = S.getProduct(el.dataset.id);
      if (!product) return;
      const ok = window.confirm('Delete "' + product.name + '"? This cannot be undone.');
      if (!ok) return;
      S.deleteProduct(el.dataset.id);
      renderView();
      refreshCounts();
      toast('Product deleted.');
    } else if (action === 'view-order') {
      openOrderView(el.dataset.id);
    } else if (action === 'order-filter') {
      state.orderFilter = el.dataset.status;
      renderView();
    } else if (action === 'msg-read') {
      S.markMessageRead(el.dataset.id, el.dataset.read === 'true');
      renderView();
      refreshCounts();
    } else if (action === 'msg-delete') {
      const ok = window.confirm('Delete this message?');
      if (!ok) return;
      S.deleteMessage(el.dataset.id);
      renderView();
      refreshCounts();
      toast('Message deleted.', 'info');
    }
  });

  /* product search filtering */
  $('#adminContent').addEventListener('input', (event) => {
    if (event.target.id !== 'adminProductSearch') return;
    const query = event.target.value.trim().toLowerCase();
    let visible = 0;
    $$('#adminContent tr[data-search]').forEach((row) => {
      const show = row.dataset.search.includes(query);
      row.hidden = !show;
      if (show) visible += 1;
    });
    const empty = $('#productEmptyRow');
    if (empty) empty.hidden = visible > 0;
  });

  /* status changes */
  document.addEventListener('change', (event) => {
    const select = event.target.closest('[data-action="order-status"]');
    if (!select) return;
    const order = S.updateOrderStatus(select.dataset.id, select.value);
    if (!order) return;
    refreshCounts();
    if (state.openOrderId === order.id) openOrderView(order.id);
    else renderView();
    toast('Order ' + order.id + ' marked "' + order.status + '".');
  });

  /* product form submit */
  document.addEventListener('submit', (event) => {
    if (event.target.id !== 'productForm') return;
    event.preventDefault();
    const form = event.target;
    const id = form.dataset.id;
    const data = new FormData(form);

    const name = String(data.get('name') || '').trim();
    const price = Number(data.get('price'));
    const stock = Number(data.get('stock'));

    if (name.length < 2) {
      toast('Give the product a name first.', 'error');
      return;
    }
    if (!(price > 0)) {
      toast('Price must be greater than zero.', 'error');
      return;
    }
    if (!(stock >= 0)) {
      toast('Stock must be zero or more.', 'error');
      return;
    }

    const sizes = String(data.get('sizes') || '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const payload = {
      name,
      brand: String(data.get('brand') || '').trim() || 'SoleHaus',
      category: String(data.get('category') || '').trim() || 'Sneakers',
      price,
      oldPrice: Number(data.get('oldPrice')) || 0,
      stock,
      badge: String(data.get('badge') || ''),
      sizes: sizes.length ? sizes : S.DEFAULT_SIZES.slice(),
      desc: String(data.get('desc') || '').trim(),
      image: String(data.get('image') || IMAGES[0][1])
    };

    if (id) S.updateProduct(id, payload);
    else S.addProduct(payload);

    closeAdminModal();
    renderView();
    refreshCounts();
    toast(id ? 'Product updated.' : 'Product added to the catalog.');
  });

  /* escape key */
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!$('#adminModal').hidden) {
      closeAdminModal();
      return;
    }
    if ($('#adminSidebar').classList.contains('is-open')) closeSidebar();
  });

  /* keep views fresh when another tab changes data */
  window.addEventListener('storage', (event) => {
    if (!event.key || !event.key.startsWith('solehaus_')) return;
    if (!app.hidden) {
      renderView();
      refreshCounts();
    }
  });

  refreshCounts();
})();
