/* ============================================================
   SoleHaus — storefront application
   ============================================================ */
(function () {
  'use strict';

  const S = window.Store;
  S.init();

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const money = S.money;
  const esc = S.esc;

  const BANK = {
    name: 'Meezan Bank Ltd.',
    title: 'SoleHaus Trading Co.',
    account: '0102 3456 7890 1234',
    iban: 'PK36 MEZN 0001 0234 5678 9012'
  };

  const state = {
    products: [],
    session: null,
    filter: { category: 'All', query: '', sort: 'featured' },
    activeProduct: null,
    selectedSize: null,
    modalQty: 1,
    authMode: 'login',
    pendingCheckout: false,
    co: { step: 1, payment: 'cod', customer: {}, ref: '' },
    lastOrder: null
  };

  const revealObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' })
    : null;

  /* ---------- utilities ---------- */
  function observeReveals(root) {
    if (!revealObserver) return;
    $$('.reveal', root || document).forEach((el) => revealObserver.observe(el));
  }

  function toast(message, type) {
    const box = $('#toasts');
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
    }, 3400);
  }

  function fmtDate(iso, withTime) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const opts = { day: '2-digit', month: 'short', year: 'numeric' };
    if (withTime) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
    return d.toLocaleDateString('en-GB', opts);
  }

  function monthYear(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }

  function statusClass(status) {
    return 'is-' + String(status || '').toLowerCase().replace(/\s+/g, '-');
  }

  function paymentLabel(payment) {
    return payment === 'bank' ? 'Bank transfer' : 'Cash on delivery';
  }

  function initials(name) {
    return String(name || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('');
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => toast('Copied to clipboard.'))
        .catch(() => toast('Copy failed — please copy it manually.', 'error'));
      return;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      toast('Copied to clipboard.');
    } catch (err) {
      toast('Copy failed — please copy it manually.', 'error');
    }
    area.remove();
  }

  /* ---------- overlays ---------- */
  function syncScrollLock() {
    const anyModal = $$('.modal').some((m) => !m.hidden);
    const cartOpen = $('#cartDrawer').classList.contains('is-open');
    document.body.classList.toggle('no-scroll', anyModal || cartOpen);
  }

  function openModal(modal) {
    if (!modal) return;
    modal.hidden = false;
    const panel = $('.modal-panel', modal);
    if (panel) panel.scrollTop = 0;
    syncScrollLock();
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.hidden = true;
    syncScrollLock();
  }

  function closeAllModals() {
    $$('.modal').forEach((m) => { m.hidden = true; });
    syncScrollLock();
  }

  function openCart() {
    $('#cartDrawer').classList.add('is-open');
    $('#cartDrawer').setAttribute('aria-hidden', 'false');
    $('#overlay').hidden = false;
    renderCart();
    syncScrollLock();
  }

  function closeCart() {
    $('#cartDrawer').classList.remove('is-open');
    $('#cartDrawer').setAttribute('aria-hidden', 'true');
    $('#overlay').hidden = true;
    syncScrollLock();
  }

  /* ---------- header ---------- */
  function updateHeaderAccount() {
    const label = $('#accountLabel');
    const avatar = $('#accountAvatar');
    if (state.session) {
      label.textContent = state.session.name.split(/\s+/)[0];
      avatar.innerHTML = esc(initials(state.session.name));
      avatar.classList.add('is-on');
    } else {
      label.textContent = 'Sign in';
      avatar.innerHTML = '<svg class="icon"><use href="#i-user"></use></svg>';
      avatar.classList.remove('is-on');
    }
  }

  /* ---------- products ---------- */
  function renderCategories() {
    const box = $('#categoryChips');
    if (!box) return;
    const cats = S.getCategories();
    if (!cats.includes(state.filter.category)) state.filter.category = 'All';
    box.innerHTML = cats.map((c) => (
      '<button type="button" class="chip' + (c === state.filter.category ? ' is-active' : '') +
      '" data-action="filter" data-category="' + esc(c) + '" role="tab" aria-selected="' +
      (c === state.filter.category) + '">' + esc(c) + '</button>'
    )).join('');
  }

  function productCard(p) {
    const rating = Number(p.rating) || 0;
    const discount = p.oldPrice && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const badge = p.badge
      ? '<span class="p-badge' + (p.badge === 'Sale' ? ' is-sale' : '') + '">' + esc(p.badge) + '</span>'
      : '';
    const lowStock = p.stock === 0
      ? '<span class="p-low is-out">Sold out</span>'
      : (p.stock <= 5 ? '<span class="p-low">Only ' + p.stock + ' left</span>' : '');

    return (
      '<article class="product-card reveal" data-action="view-product" data-id="' + p.id + '">' +
        '<div class="product-media">' +
          badge +
          (discount ? '<span class="p-discount">-' + discount + '%</span>' : '') +
          '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy">' +
          '<span class="p-hover">View details <svg class="icon"><use href="#i-arrow-up-right"></use></svg></span>' +
        '</div>' +
        '<div class="product-info">' +
          '<div class="product-row">' +
            '<span class="p-brand">' + esc(p.brand) + '</span>' +
            '<span class="p-rating"><svg class="icon icon-star"><use href="#i-star"></use></svg>' + rating.toFixed(1) + '</span>' +
          '</div>' +
          '<h3 class="p-name">' + esc(p.name) + '</h3>' +
          '<div class="product-row p-foot">' +
            '<span class="p-price">' + money(p.price) +
              (p.oldPrice && p.oldPrice > p.price ? '<s>' + money(p.oldPrice) + '</s>' : '') +
            '</span>' +
            '<button type="button" class="p-add" data-action="quick-add" data-id="' + p.id + '"' +
              (p.stock === 0 ? ' disabled' : '') + ' aria-label="Choose size for ' + esc(p.name) + '">' +
              '<svg class="icon"><use href="#i-plus"></use></svg>' +
            '</button>' +
          '</div>' +
          lowStock +
        '</div>' +
      '</article>'
    );
  }

  function renderProducts() {
    const grid = $('#productGrid');
    const empty = $('#shopEmpty');
    if (!grid) return;

    let list = state.products.slice();
    const { category, query, sort } = state.filter;

    if (category !== 'All') list = list.filter((p) => p.category === category);
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((p) => [p.name, p.brand, p.category, p.desc].join(' ').toLowerCase().includes(q));
    }

    if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'rating') list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    else if (sort === 'newest') list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    grid.innerHTML = list.map(productCard).join('');
    if (empty) empty.hidden = list.length > 0;
    observeReveals(grid);
  }

  /* ---------- product modal ---------- */
  function openProduct(id) {
    const product = S.getProduct(id);
    if (!product) return;

    state.activeProduct = product;
    state.selectedSize = null;
    state.modalQty = 1;

    const rating = Number(product.rating) || 0;
    const discount = product.oldPrice && product.oldPrice > product.price
      ? Math.round((1 - product.price / product.oldPrice) * 100) : 0;
    const stockNote = product.stock === 0
      ? '<span class="pv-stock is-out">Sold out</span>'
      : (product.stock <= 5
          ? '<span class="pv-stock">Only ' + product.stock + ' pairs left</span>'
          : '<span class="pv-stock is-ok">In stock · ships in 48h</span>');

    $('#productModalBody').innerHTML =
      '<div class="pv-grid">' +
        '<div class="pv-media">' +
          '<img src="' + esc(product.image) + '" alt="' + esc(product.name) + '">' +
          (product.badge ? '<span class="p-badge">' + esc(product.badge) + '</span>' : '') +
          (discount ? '<span class="p-discount">-' + discount + '%</span>' : '') +
        '</div>' +
        '<div class="pv-info">' +
          '<p class="eyebrow">' + esc(product.brand) + ' · ' + esc(product.category) + '</p>' +
          '<h2 class="pv-name">' + esc(product.name) + '</h2>' +
          '<div class="pv-meta">' +
            '<span class="pv-rating"><svg class="icon icon-star"><use href="#i-star"></use></svg>' +
            rating.toFixed(1) + ' · 128 reviews</span>' +
            stockNote +
          '</div>' +
          '<div class="pv-price">' + money(product.price) +
            (product.oldPrice && product.oldPrice > product.price ? '<s>' + money(product.oldPrice) + '</s>' : '') +
          '</div>' +
          '<p class="pv-desc">' + esc(product.desc) + '</p>' +
          '<div class="pv-block">' +
            '<div class="pv-label">Select size <span>(EU)</span></div>' +
            '<div class="size-grid">' +
              (product.sizes || S.DEFAULT_SIZES).map((size) => (
                '<button type="button" class="size-btn" data-action="choose-size" data-size="' + size + '">' + size + '</button>'
              )).join('') +
            '</div>' +
          '</div>' +
          '<div class="pv-buy">' +
            '<div class="qty" role="group" aria-label="Quantity">' +
              '<button type="button" data-action="modal-qty" data-delta="-1" aria-label="Decrease quantity">' +
                '<svg class="icon"><use href="#i-minus"></use></svg></button>' +
              '<span id="modalQty">1</span>' +
              '<button type="button" data-action="modal-qty" data-delta="1" aria-label="Increase quantity">' +
                '<svg class="icon"><use href="#i-plus"></use></svg></button>' +
            '</div>' +
            '<button type="button" class="btn btn-dark pv-add" data-action="add-to-bag"' +
              (product.stock === 0 ? ' disabled' : '') + '>Add to bag · ' + money(product.price) + '</button>' +
          '</div>' +
          '<ul class="pv-perks">' +
            '<li><svg class="icon"><use href="#i-truck"></use></svg>Free shipping over Rs 15,000</li>' +
            '<li><svg class="icon"><use href="#i-cash"></use></svg>Cash on delivery available</li>' +
            '<li><svg class="icon"><use href="#i-refresh"></use></svg>30-day easy returns</li>' +
          '</ul>' +
        '</div>' +
      '</div>';

    openModal($('#productModal'));
  }

  /* ---------- cart ---------- */
  function renderCart() {
    const lines = S.cartLines();
    const totals = S.cartTotals(lines);
    const body = $('#cartBody');
    const foot = $('#cartFoot');
    const badge = $('#cartBadge');
    const countLabel = $('#cartCountLabel');

    if (badge) {
      badge.textContent = totals.count;
      badge.hidden = totals.count === 0;
    }
    if (countLabel) countLabel.textContent = totals.count ? '(' + totals.count + ')' : '';

    if (!lines.length) {
      body.innerHTML =
        '<div class="cart-empty">' +
          '<span class="cart-empty-icon"><svg class="icon"><use href="#i-cart"></use></svg></span>' +
          '<h3>Your bag is empty</h3>' +
          '<p>Add a pair — your feet will thank you.</p>' +
          '<button class="btn btn-dark btn-sm" type="button" data-action="close-cart">Start shopping</button>' +
        '</div>';
      foot.innerHTML = '';
      return;
    }

    body.innerHTML = lines.map((line, index) => (
      '<div class="cart-item">' +
        '<div class="cart-thumb"><img src="' + esc(line.product.image) + '" alt="' + esc(line.product.name) + '"></div>' +
        '<div class="cart-info">' +
          '<div class="cart-top">' +
            '<strong>' + esc(line.product.name) + '</strong>' +
            '<button type="button" class="cart-remove" data-action="cart-remove" data-index="' + index + '" aria-label="Remove ' + esc(line.product.name) + '">' +
              '<svg class="icon"><use href="#i-trash"></use></svg>' +
            '</button>' +
          '</div>' +
          '<span class="cart-meta">Size ' + line.size + ' · ' + money(line.product.price) + '</span>' +
          '<div class="cart-bottom">' +
            '<div class="qty" role="group" aria-label="Quantity">' +
              '<button type="button" data-action="cart-dec" data-index="' + index + '" aria-label="Decrease quantity">' +
                '<svg class="icon"><use href="#i-minus"></use></svg></button>' +
              '<span>' + line.qty + '</span>' +
              '<button type="button" data-action="cart-inc" data-index="' + index + '" aria-label="Increase quantity">' +
                '<svg class="icon"><use href="#i-plus"></use></svg></button>' +
            '</div>' +
            '<strong class="cart-line">' + money(line.product.price * line.qty) + '</strong>' +
          '</div>' +
        '</div>' +
      '</div>'
    )).join('');

    foot.innerHTML =
      '<div class="cart-sum-row"><span>Subtotal</span><strong>' + money(totals.subtotal) + '</strong></div>' +
      '<div class="cart-sum-row"><span>Shipping</span><strong' + (totals.shipping === 0 ? ' class="is-free">Free' : '>' + money(totals.shipping)) + '</strong></div>' +
      '<div class="cart-sum-row is-total"><span>Total</span><strong>' + money(totals.total) + '</strong></div>' +
      '<p class="cart-note">Taxes included · Delivery in 2–4 working days. Pay cash on delivery or by bank transfer.</p>' +
      '<button type="button" class="btn btn-dark btn-block" data-action="checkout">Checkout' +
        '<svg class="icon"><use href="#i-arrow-right"></use></svg></button>';
  }

  /* ---------- auth ---------- */
  function setAuthMode(mode) {
    state.authMode = mode;
    const loginForm = $('#loginForm');
    const signupForm = $('#signupForm');
    loginForm.hidden = mode !== 'login';
    signupForm.hidden = mode !== 'signup';
    $$('.auth-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.mode === mode));

    $('#authTitle').textContent = mode === 'login' ? 'Welcome back.' : 'Join SoleHaus.';
    $('#authSub').textContent = mode === 'login'
      ? 'Sign in to track orders, keep your bag and check out faster.'
      : 'Create an account to check out, track orders and get first access to drops.';
    $('#authSwitch').innerHTML = mode === 'login'
      ? 'New to SoleHaus? <button type="button" data-action="auth-tab" data-mode="signup">Create an account</button>'
      : 'Already have an account? <button type="button" data-action="auth-tab" data-mode="login">Sign in</button>';

    $('#loginError').textContent = '';
    $('#signupError').textContent = '';
  }

  function openAuth(mode) {
    setAuthMode(mode || 'login');
    openModal($('#authModal'));
    window.setTimeout(() => {
      const form = state.authMode === 'login' ? $('#loginForm') : $('#signupForm');
      const input = form && form.querySelector('input');
      if (input) input.focus();
    }, 120);
  }

  function handleLoginSuccess(user) {
    state.session = user;
    updateHeaderAccount();
    closeModal($('#authModal'));
    toast('Welcome back, ' + user.name.split(/\s+/)[0] + '.');
    if (state.pendingCheckout) {
      state.pendingCheckout = false;
      window.setTimeout(openCheckout, 260);
    }
  }

  /* ---------- checkout ---------- */
  function startCheckout() {
    if (!S.cartLines().length) {
      toast('Your bag is empty — add a pair first.', 'error');
      return;
    }
    if (!S.getUser()) {
      state.pendingCheckout = true;
      openAuth('login');
      toast('Sign in to continue to checkout.', 'info');
      return;
    }
    openCheckout();
  }

  function openCheckout() {
    const user = S.getUser();
    if (!user) return;
    closeCart();
    state.co = {
      step: 1,
      payment: 'cod',
      ref: '',
      customer: { name: user.name, email: user.email, phone: '', address: '', city: '', postal: '', notes: '' }
    };
    state.lastOrder = null;
    renderCheckout();
    openModal($('#checkoutModal'));
  }

  function coSteps(step) {
    const items = [
      { n: 1, label: 'Delivery' },
      { n: 2, label: 'Payment' },
      { n: 3, label: 'Confirmed' }
    ];
    return '<div class="co-steps">' + items.map((item) => {
      const cls = step === item.n ? ' is-active' : step > item.n ? ' is-done' : '';
      const mark = step > item.n ? '<svg class="icon"><use href="#i-check"></use></svg>' : item.n;
      return '<span class="co-step' + cls + '"><b>' + mark + '</b>' + item.label + '</span>';
    }).join('') + '</div>';
  }

  function summaryHTML(lines, totals) {
    return (
      '<h3>Order summary</h3>' +
      '<div class="co-items">' + lines.map((line) => (
        '<div class="co-item">' +
          '<div class="co-thumb"><img src="' + esc(line.product.image) + '" alt=""><span>' + line.qty + '</span></div>' +
          '<div class="co-item-info"><strong>' + esc(line.product.name) + '</strong><small>Size ' + line.size + '</small></div>' +
          '<em>' + money(line.product.price * line.qty) + '</em>' +
        '</div>'
      )).join('') + '</div>' +
      '<div class="cart-sum-row"><span>Subtotal</span><strong>' + money(totals.subtotal) + '</strong></div>' +
      '<div class="cart-sum-row"><span>Shipping</span><strong' + (totals.shipping === 0 ? ' class="is-free">Free' : '>' + money(totals.shipping)) + '</strong></div>' +
      '<div class="cart-sum-row is-total"><span>Total</span><strong>' + money(totals.total) + '</strong></div>' +
      '<p class="co-secure"><svg class="icon"><use href="#i-lock"></use></svg>Secure checkout · your details stay on this device</p>'
    );
  }

  function bankMiniHTML() {
    return (
      '<div class="bank-mini">' +
        '<div><span>Bank</span><strong>' + BANK.name + '</strong></div>' +
        '<div><span>Account title</span><strong>' + BANK.title + '</strong></div>' +
        '<div><span>Account no.</span><strong>' + BANK.account + '</strong></div>' +
        '<div><span>IBAN</span><strong>' + BANK.iban + '</strong></div>' +
      '</div>'
    );
  }

  function renderCheckout() {
    const body = $('#checkoutBody');
    const lines = S.cartLines();
    const totals = S.cartTotals(lines);

    if (state.co.step === 3 && state.lastOrder) {
      body.innerHTML = successHTML(state.lastOrder);
      return;
    }

    if (!lines.length) {
      body.innerHTML =
        '<div class="co-wrap"><div class="co-empty">' +
          '<h2>Your bag is empty.</h2><p>Add something you love and come back.</p>' +
          '<button class="btn btn-dark btn-sm" type="button" data-action="close-modal">Close</button>' +
        '</div></div>';
      return;
    }

    const c = state.co.customer || {};
    const isBank = state.co.payment === 'bank';

    const addressStep =
      '<form class="co-form" id="addressForm">' +
        '<div class="co-form-grid">' +
          '<label class="field"><span>Full name</span><input type="text" name="name" required value="' + esc(c.name || '') + '" autocomplete="name"></label>' +
          '<label class="field"><span>Phone</span><input type="tel" name="phone" required minlength="7" maxlength="20" value="' + esc(c.phone || '') + '" placeholder="03XX XXXXXXX" autocomplete="tel"></label>' +
        '</div>' +
        '<label class="field"><span>Email</span><input type="email" name="email" required value="' + esc(c.email || '') + '" autocomplete="email"></label>' +
        '<label class="field"><span>Street address</span><input type="text" name="address" required value="' + esc(c.address || '') + '" placeholder="House, street, area" autocomplete="street-address"></label>' +
        '<div class="co-form-grid">' +
          '<label class="field"><span>City</span><input type="text" name="city" required value="' + esc(c.city || '') + '" placeholder="Lahore" autocomplete="address-level2"></label>' +
          '<label class="field"><span>Postal code</span><input type="text" name="postal" value="' + esc(c.postal || '') + '" placeholder="54000" autocomplete="postal-code"></label>' +
        '</div>' +
        '<label class="field"><span>Delivery notes <em>(optional)</em></span><textarea name="notes" rows="2" placeholder="Landmark, gate code, preferred time…">' + esc(c.notes || '') + '</textarea></label>' +
        '<div class="co-actions">' +
          '<span class="co-hint">Delivery in 2–4 working days.</span>' +
          '<button class="btn btn-dark" type="submit">Continue to payment <svg class="icon"><use href="#i-arrow-right"></use></svg></button>' +
        '</div>' +
      '</form>';

    const paymentStep =
      '<form class="co-form" id="paymentForm">' +
        '<div class="pay-options">' +
          '<label class="pay-option' + (!isBank ? ' is-selected' : '') + '">' +
            '<input type="radio" name="payment" value="cod"' + (!isBank ? ' checked' : '') + '>' +
            '<span class="pay-icon"><svg class="icon"><use href="#i-cash"></use></svg></span>' +
            '<span class="pay-text"><strong>Cash on delivery</strong><p>Pay the rider in cash when your pair arrives. Available nationwide.</p></span>' +
            '<span class="pay-check"><svg class="icon"><use href="#i-check"></use></svg></span>' +
          '</label>' +
          '<label class="pay-option' + (isBank ? ' is-selected' : '') + '">' +
            '<input type="radio" name="payment" value="bank"' + (isBank ? ' checked' : '') + '>' +
            '<span class="pay-icon"><svg class="icon"><use href="#i-bank"></use></svg></span>' +
            '<span class="pay-text"><strong>Bank transfer</strong><p>Transfer to our Meezan Bank account. We dispatch once payment is verified.</p></span>' +
            '<span class="pay-check"><svg class="icon"><use href="#i-check"></use></svg></span>' +
          '</label>' +
        '</div>' +
        '<div class="co-field-reveal' + (isBank ? ' is-open' : '') + '" id="bankFields">' +
          bankMiniHTML() +
          '<label class="field"><span>Transaction ID / reference <em>(optional)</em></span>' +
            '<input type="text" name="paymentRef" value="' + esc(state.co.ref || '') + '" placeholder="e.g. MZN-88412003"></label>' +
          '<p class="co-hint">Already transferred? Add the reference so we can match your payment faster.</p>' +
        '</div>' +
        '<div class="co-actions">' +
          '<button class="btn btn-ghost" type="button" data-action="co-back">Back to address</button>' +
          '<button class="btn btn-dark" type="submit">Place order · ' + money(totals.total) + '</button>' +
        '</div>' +
      '</form>';

    body.innerHTML =
      '<div class="co-wrap">' +
        '<div class="co-top">' +
          '<p class="eyebrow">Checkout</p>' +
          '<h2>' + (state.co.step === 1 ? 'Where should we deliver?' : 'Choose how to pay') + '</h2>' +
          coSteps(state.co.step) +
        '</div>' +
        '<div class="co-grid">' +
          '<div class="co-main">' + (state.co.step === 1 ? addressStep : paymentStep) + '</div>' +
          '<aside class="co-summary">' + summaryHTML(lines, totals) + '</aside>' +
        '</div>' +
      '</div>';
  }

  function successHTML(order) {
    const isBank = order.payment === 'bank';
    const paymentBlock = isBank
      ? '<div class="success-payment">' +
          '<h4>Transfer details</h4>' +
          bankMiniHTML() +
          '<div class="success-amount"><span>Amount</span><strong>' + money(order.total) + '</strong></div>' +
          '<div class="success-amount"><span>Reference</span><strong>' + esc(order.id) + '</strong></div>' +
          (order.paymentRef ? '<div class="success-amount"><span>Your T-ID</span><strong>' + esc(order.paymentRef) + '</strong></div>' : '') +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-iban" data-copy="' + esc(BANK.iban) + '">Copy IBAN</button>' +
          '<p class="success-note">We ship within 24 hours of payment verification. Send your receipt to <a href="mailto:orders@solehaus.pk">orders@solehaus.pk</a> quoting the reference above.</p>' +
        '</div>'
      : '<div class="success-payment">' +
          '<h4>Cash on delivery</h4>' +
          '<p class="success-note">Keep <strong>' + money(order.total) + '</strong> ready in cash. Our rider will call <strong>' + esc(order.customer.phone) + '</strong> before delivery.</p>' +
        '</div>';

    return (
      '<div class="co-wrap co-success">' +
        '<span class="success-icon"><svg class="icon"><use href="#i-check"></use></svg></span>' +
        '<p class="eyebrow">Order ' + esc(order.id) + ' confirmed</p>' +
        '<h2>' + (isBank ? 'Almost there — complete your transfer.' : 'You\'re all set' + (order.customer.name ? ', ' + esc(order.customer.name.split(/\s+/)[0]) : '') + '.') + '</h2>' +
        '<p class="co-success-sub">' + esc(order.items.reduce((n, i) => n + i.qty, 0)) + ' pair(s) · ' + money(order.total) + ' · ' + paymentLabel(order.payment) + '. Delivering to ' + esc(order.customer.address) + ', ' + esc(order.customer.city) + '.</p>' +
        paymentBlock +
        '<div class="success-actions">' +
          '<button type="button" class="btn btn-dark" data-action="close-checkout">Continue shopping</button>' +
          '<button type="button" class="btn btn-ghost" data-action="view-orders">View my orders</button>' +
        '</div>' +
      '</div>'
    );
  }

  /* ---------- account ---------- */
  function openAccount() {
    const user = S.getUser();
    if (!user) {
      openAuth('login');
      toast('Sign in to see your orders.', 'info');
      return;
    }
    state.session = user;
    updateHeaderAccount();
    renderAccount();
    openModal($('#accountModal'));
  }

  function orderCard(order) {
    const count = order.items.reduce((n, i) => n + i.qty, 0);
    const itemsList = order.items.map((item) => (
      '<li><img src="' + esc(item.image) + '" alt=""><span>' + esc(item.name) + ' · EU ' + item.size + ' × ' + item.qty + '</span><strong>' + money(item.price * item.qty) + '</strong></li>'
    )).join('');

    return (
      '<details class="order-card">' +
        '<summary>' +
          '<div class="order-main"><strong>' + esc(order.id) + '</strong><span>' + fmtDate(order.createdAt) + ' · ' + count + ' item(s) · ' + paymentLabel(order.payment) + '</span></div>' +
          '<div class="order-side"><span class="status ' + statusClass(order.status) + '">' + esc(order.status) + '</span><strong>' + money(order.total) + '</strong></div>' +
        '</summary>' +
        '<div class="order-details">' +
          '<ul class="order-items">' + itemsList + '</ul>' +
          '<div class="order-meta">' +
            '<div><span>Deliver to</span><strong>' + esc(order.customer.name) + ', ' + esc(order.customer.address) + ', ' + esc(order.customer.city) + '</strong></div>' +
            '<div><span>Payment</span><strong>' + paymentLabel(order.payment) + (order.paymentRef ? ' · ' + esc(order.paymentRef) : '') + '</strong></div>' +
            '<div><span>Total paid</span><strong>' + money(order.total) + '</strong></div>' +
          '</div>' +
        '</div>' +
      '</details>'
    );
  }

  function renderAccount() {
    const body = $('#accountBody');
    const user = state.session;
    if (!user) return;
    const orders = S.getMyOrders();

    body.innerHTML =
      '<div class="account-head">' +
        '<span class="account-avatar">' + esc(initials(user.name)) + '</span>' +
        '<div class="account-id"><h2>' + esc(user.name) + '</h2><p>' + esc(user.email) + ' · Member since ' + monthYear(user.createdAt) + '</p></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="logout"><svg class="icon"><use href="#i-logout"></use></svg>Sign out</button>' +
      '</div>' +
      '<div class="account-section">' +
        '<div class="account-section-head"><h3>Order history</h3><span>' + orders.length + ' order' + (orders.length === 1 ? '' : 's') + '</span></div>' +
        (orders.length
          ? orders.map(orderCard).join('')
          : '<div class="account-empty"><p>No orders yet — your first pair is waiting.</p><button type="button" class="btn btn-dark btn-sm" data-action="close-account-shop">Shop now</button></div>') +
      '</div>';
  }

  /* ---------- events ---------- */
  function bindEvents() {
    /* delegated actions */
    document.addEventListener('click', (event) => {
      const el = event.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;

      switch (action) {
        case 'open-cart':
          event.preventDefault();
          openCart();
          break;

        case 'close-cart':
          closeCart();
          break;

        case 'close-modal':
          closeModal(el.closest('.modal'));
          break;

        case 'view-product':
        case 'quick-add':
          openProduct(el.dataset.id);
          break;

        case 'open-featured': {
          const featured = state.products.find((p) => p.badge === 'New') || state.products[0];
          if (featured) openProduct(featured.id);
          break;
        }

        case 'choose-size':
          state.selectedSize = Number(el.dataset.size);
          $$('.size-btn', el.parentElement).forEach((btn) => btn.classList.toggle('is-selected', btn === el));
          break;

        case 'modal-qty': {
          if (!state.activeProduct) break;
          const delta = Number(el.dataset.delta);
          const next = Math.min(state.activeProduct.stock, Math.max(1, state.modalQty + delta));
          state.modalQty = next;
          const label = $('#modalQty');
          if (label) label.textContent = next;
          break;
        }

        case 'add-to-bag': {
          if (!state.activeProduct) break;
          if (!state.selectedSize) {
            toast('Pick a size first.', 'error');
            break;
          }
          try {
            S.addToCart(state.activeProduct.id, state.selectedSize, state.modalQty);
            toast('Added to bag — EU ' + state.selectedSize + '.');
            closeModal($('#productModal'));
            renderCart();
            openCart();
          } catch (err) {
            toast(err.message, 'error');
          }
          break;
        }

        case 'cart-inc':
        case 'cart-dec':
          try {
            S.updateCartQty(Number(el.dataset.index), action === 'cart-inc' ? 1 : -1);
            renderCart();
          } catch (err) {
            toast(err.message, 'error');
          }
          break;

        case 'cart-remove':
          S.removeCartItem(Number(el.dataset.index));
          renderCart();
          toast('Removed from bag.', 'info');
          break;

        case 'checkout':
          startCheckout();
          break;

        case 'co-back':
          state.co.step = 1;
          renderCheckout();
          break;

        case 'copy-iban':
          copyText(el.dataset.copy || BANK.iban);
          break;

        case 'close-checkout':
          closeModal($('#checkoutModal'));
          $('#shop').scrollIntoView({ behavior: 'smooth' });
          break;

        case 'view-orders':
          closeModal($('#checkoutModal'));
          openAccount();
          break;

        case 'account':
          event.preventDefault();
          openAccount();
          break;

        case 'auth-tab':
          setAuthMode(el.dataset.mode || 'login');
          break;

        case 'logout':
          S.logout();
          state.session = null;
          updateHeaderAccount();
          closeModal($('#accountModal'));
          toast('Signed out. See you soon.', 'info');
          break;

        case 'close-account-shop':
          closeModal($('#accountModal'));
          $('#shop').scrollIntoView({ behavior: 'smooth' });
          break;

        case 'filter':
          state.filter.category = el.dataset.category;
          renderCategories();
          renderProducts();
          break;

        case 'reset-filters':
          state.filter = { category: 'All', query: '', sort: 'featured' };
          $('#shopSearch').value = '';
          $('#shopSort').value = 'featured';
          renderCategories();
          renderProducts();
          break;

        case 'search-jump':
          $('#shop').scrollIntoView({ behavior: 'smooth' });
          window.setTimeout(() => $('#shopSearch').focus(), 450);
          break;

        case 'nav-toggle': {
          const nav = $('#siteNav');
          const open = nav.classList.toggle('is-open');
          el.setAttribute('aria-expanded', String(open));
          break;
        }

        default:
          break;
      }
    });

    /* close cart via overlay */
    $('#overlay').addEventListener('click', closeCart);

    /* contact */
    $('#contactForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.target;
      const data = new FormData(form);
      S.addMessage({
        type: 'contact',
        name: data.get('name'),
        email: data.get('email'),
        subject: data.get('subject'),
        message: data.get('message')
      });
      form.reset();
      toast('Message sent — we\'ll reply within one business day.');
    });

    /* newsletter */
    $('#newsletterForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.target;
      const email = new FormData(form).get('email');
      S.addMessage({ type: 'newsletter', email: email, subject: 'Newsletter signup', message: 'Joined the list from the storefront.' });
      form.reset();
      toast('You\'re on the list. Watch your inbox.');
    });

    /* login */
    $('#loginForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const button = form.querySelector('button[type="submit"]');
      const error = $('#loginError');
      error.textContent = '';
      button.disabled = true;
      try {
        const data = new FormData(form);
        const user = await S.login(data.get('email'), data.get('password'));
        form.reset();
        handleLoginSuccess(user);
      } catch (err) {
        error.textContent = err.message;
      } finally {
        button.disabled = false;
      }
    });

    /* signup */
    $('#signupForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const button = form.querySelector('button[type="submit"]');
      const error = $('#signupError');
      error.textContent = '';
      button.disabled = true;
      try {
        const data = new FormData(form);
        if (data.get('password') !== data.get('confirm')) throw new Error('Passwords do not match.');
        const user = await S.signup({
          name: data.get('name'),
          email: data.get('email'),
          password: data.get('password')
        });
        form.reset();
        state.session = user;
        updateHeaderAccount();
        closeModal($('#authModal'));
        toast('Account created — welcome aboard.');
        if (state.pendingCheckout) {
          state.pendingCheckout = false;
          window.setTimeout(openCheckout, 260);
        }
      } catch (err) {
        error.textContent = err.message;
      } finally {
        button.disabled = false;
      }
    });

    /* shop search + sort */
    let searchTimer = null;
    $('#shopSearch').addEventListener('input', (event) => {
      const value = event.target.value;
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        state.filter.query = value.trim();
        renderProducts();
      }, 140);
    });

    $('#shopSort').addEventListener('change', (event) => {
      state.filter.sort = event.target.value;
      renderProducts();
    });

    /* checkout: address step */
    document.addEventListener('submit', (event) => {
      const form = event.target;

      if (form.id === 'addressForm') {
        event.preventDefault();
        const data = new FormData(form);
        state.co.customer = {
          name: data.get('name') || '',
          email: data.get('email') || '',
          phone: data.get('phone') || '',
          address: data.get('address') || '',
          city: data.get('city') || '',
          postal: data.get('postal') || '',
          notes: data.get('notes') || ''
        };
        state.co.step = 2;
        renderCheckout();
        const panel = $('#checkoutModal .modal-panel');
        if (panel) panel.scrollTop = 0;
      }

      if (form.id === 'paymentForm') {
        event.preventDefault();
        const data = new FormData(form);
        state.co.ref = state.co.payment === 'bank' ? (data.get('paymentRef') || '') : '';
        try {
          const order = S.placeOrder(state.co.customer, state.co.payment, state.co.ref);
          state.lastOrder = order;
          state.co.step = 3;
          state.products = S.getProducts();
          renderProducts();
          renderCart();
          renderCheckout();
          const panel = $('#checkoutModal .modal-panel');
          if (panel) panel.scrollTop = 0;
        } catch (err) {
          toast(err.message, 'error');
        }
      }
    });

    /* payment choice */
    document.addEventListener('change', (event) => {
      const target = event.target;
      if (target.name === 'payment' && target.closest('#paymentForm')) {
        state.co.payment = target.value;
        $$('.pay-option').forEach((option) => {
          option.classList.toggle('is-selected', option.querySelector('input').checked);
        });
        const bankFields = $('#bankFields');
        if (bankFields) bankFields.classList.toggle('is-open', target.value === 'bank');
      }
      if (target.name === 'paymentRef') {
        state.co.ref = target.value;
      }
    });

    /* nav link click closes mobile menu */
    $$('#siteNav a').forEach((link) => {
      link.addEventListener('click', () => {
        $('#siteNav').classList.remove('is-open');
        $('.nav-toggle').setAttribute('aria-expanded', 'false');
      });
    });

    /* header shadow */
    const header = $('#siteHeader');
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* escape to close */
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const openModals = $$('.modal').filter((m) => !m.hidden);
      if (openModals.length) {
        closeModal(openModals[openModals.length - 1]);
        return;
      }
      if ($('#cartDrawer').classList.contains('is-open')) closeCart();
    });
  }

  /* ---------- cross-tab sync ---------- */
  function bindStorageSync() {
    window.addEventListener('storage', (event) => {
      if (!event.key || !event.key.startsWith('solehaus_')) return;
      state.products = S.getProducts();
      state.session = S.getUser();
      updateHeaderAccount();
      renderCategories();
      renderProducts();
      renderCart();
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    state.products = S.getProducts();
    state.session = S.getUser();
    renderCategories();
    renderProducts();
    updateHeaderAccount();
    renderCart();
    observeReveals(document);
    bindEvents();
    bindStorageSync();
  }

  boot();
})();
