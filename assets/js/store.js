/* ============================================================
   SoleHaus — local data layer ("backend")
   Runs entirely in the browser so the site works with VS Code
   Live Server / Live Preview. Data persists in localStorage.
   ============================================================ */
(function (global) {
  'use strict';

  const ADMIN_USERNAME = 'Muzamil';
  const ADMIN_PASSWORD = 'password8989$$';
  const ADMIN_KEY = 'solehaus_admin_v1'; // sessionStorage: per-tab admin login
  const FREE_SHIPPING_MIN = 15000;
  const SHIPPING_FEE = 300;

  const KEYS = {
    products: 'solehaus_products_v1',
    users: 'solehaus_users_v1',
    orders: 'solehaus_orders_v1',
    messages: 'solehaus_messages_v1',
    cart: 'solehaus_cart_v1',
    session: 'solehaus_session_v1'
  };

  const ORDER_STATUSES = ['Pending payment', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
  const DEFAULT_SIZES = [39, 40, 41, 42, 43, 44, 45];

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const now = () => new Date().toISOString();

  function readLocal(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? clone(fallback) : JSON.parse(raw);
    } catch (err) {
      console.warn('Could not read', key, err);
      return clone(fallback);
    }
  }

  function writeLocal(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.error('Could not save', key, err);
      return false;
    }
  }

  /* ---------- seed catalog ---------- */
  const SEED_PRODUCTS = [
    {
      id: 'p1', name: 'Aurora Runner 2', brand: 'SoleHaus', category: 'Sneakers',
      price: 21900, oldPrice: 24900, stock: 14, rating: 4.8, badge: 'New',
      image: 'assets/images/shoe-aurora.png', createdAt: '2026-11-28T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'Chunky, cloud-soft and built to turn heads. A layered suede upper sits on a sculpted foam sole that eats pavement for breakfast.'
    },
    {
      id: 'p2', name: 'Velocity Pro', brand: 'SoleHaus', category: 'Running',
      price: 18500, oldPrice: 0, stock: 9, rating: 4.9, badge: 'Best seller',
      image: 'assets/images/shoe-velocity.png', createdAt: '2026-10-02T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'A featherweight knit racer with a volt foam midsole. Tuned for 5Ks, long runs and everything in between.'
    },
    {
      id: 'p3', name: "Court Legend '84", brand: 'SoleHaus', category: 'Basketball',
      price: 24900, oldPrice: 0, stock: 6, rating: 4.7, badge: '',
      image: 'assets/images/shoe-court.png', createdAt: '2026-09-15T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'A love letter to the hardwood. Premium tumbled leather, a padded collar and a herringbone grip that squeaks on cue.'
    },
    {
      id: 'p4', name: 'The Oxford No.7', brand: 'SoleHaus', category: 'Formal',
      price: 27900, oldPrice: 0, stock: 8, rating: 4.6, badge: '',
      image: 'assets/images/shoe-oxford.png', createdAt: '2026-08-20T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'Hand-burnished full-grain leather with brogue detailing. Boardroom sharp, dinner ready, built to be re-soled for years.'
    },
    {
      id: 'p5', name: 'Chelsea Crepe', brand: 'SoleHaus', category: 'Boots',
      price: 23500, oldPrice: 0, stock: 11, rating: 4.8, badge: '',
      image: 'assets/images/shoe-chelsea.png', createdAt: '2026-09-01T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'Buttery tan suede over a chunky crepe sole. Slip on, walk out, repeat — from October through March.'
    },
    {
      id: 'p6', name: 'Cloud Low', brand: 'SoleHaus', category: 'Sneakers',
      price: 16500, oldPrice: 0, stock: 22, rating: 4.5, badge: '',
      image: 'assets/images/shoe-cloud.png', createdAt: '2026-07-10T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'The clean white low-top you will live in. Soft leather, slim profile, zero effort — works with literally everything.'
    },
    {
      id: 'p7', name: 'Terra Trail GTX', brand: 'SoleHaus', category: 'Running',
      price: 26500, oldPrice: 0, stock: 5, rating: 4.9, badge: 'Limited',
      image: 'assets/images/shoe-terra.png', createdAt: '2026-11-05T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'Waterproof panels and 5 mm lugs built for wet trails and weekend escapes. Grip first, everything else second.'
    },
    {
      id: 'p8', name: 'Drift Canvas', brand: 'SoleHaus', category: 'Sneakers',
      price: 9900, oldPrice: 12500, stock: 30, rating: 4.4, badge: 'Sale',
      image: 'assets/images/shoe-drift.png', createdAt: '2026-06-18T10:00:00.000Z',
      sizes: DEFAULT_SIZES,
      desc: 'A vulcanised canvas classic in deep navy. Skate it, walk it, wear it out — then buy another pair.'
    }
  ];

  /* ---------- helpers ---------- */
  let fallbackCounter = 0;

  function uid(prefix) {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return prefix + global.crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
    }
    fallbackCounter += 1;
    return prefix + Date.now().toString(36).toUpperCase() + fallbackCounter.toString(36).toUpperCase();
  }

  function randomSalt(len) {
    const chars = 'abcdef0123456789';
    let out = '';
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(len);
      global.crypto.getRandomValues(bytes);
      for (let i = 0; i < len; i += 1) out += chars[bytes[i] % 16];
      return out;
    }
    for (let i = 0; i < len; i += 1) out += chars[Math.floor(Math.random() * 16)];
    return out;
  }

  async function hashPassword(password, salt) {
    const input = salt + '::' + password;
    if (global.crypto && global.crypto.subtle && global.TextEncoder) {
      const digest = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Fallback for non-secure contexts (e.g. opening the file directly)
    let h = 5381;
    for (let i = 0; i < input.length; i += 1) {
      h = ((h << 5) + h) ^ input.charCodeAt(i);
    }
    return 'fb_' + (h >>> 0).toString(16) + '_' + input.length;
  }

  function money(n) {
    return 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-US');
  }

  function esc(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function slugCategory(list) {
    const cats = ['All'];
    list.forEach((p) => { if (!cats.includes(p.category)) cats.push(p.category); });
    return cats;
  }

  /* ---------- init ---------- */
  function init() {
    const seeds = { products: KEYS.products };
    if (localStorage.getItem(seeds.products) === null) writeLocal(KEYS.products, SEED_PRODUCTS);
    if (localStorage.getItem(KEYS.users) === null) writeLocal(KEYS.users, []);
    if (localStorage.getItem(KEYS.orders) === null) writeLocal(KEYS.orders, []);
    if (localStorage.getItem(KEYS.messages) === null) writeLocal(KEYS.messages, []);
    if (localStorage.getItem(KEYS.cart) === null) writeLocal(KEYS.cart, []);
    getUser(); // clears stale sessions
  }

  /* ---------- products ---------- */
  function getProducts() { return readLocal(KEYS.products, SEED_PRODUCTS); }
  function saveProducts(list) { return writeLocal(KEYS.products, list); }
  function getProduct(id) { return getProducts().find((p) => p.id === id) || null; }

  function addProduct(data) {
    const list = getProducts();
    const product = {
      id: uid('p'),
      name: data.name,
      brand: data.brand || 'SoleHaus',
      category: data.category || 'Sneakers',
      price: Number(data.price) || 0,
      oldPrice: Number(data.oldPrice) || 0,
      stock: Number.isFinite(Number(data.stock)) ? Number(data.stock) : 0,
      rating: Number(data.rating) || 4.5,
      badge: data.badge || '',
      image: data.image || 'assets/images/shoe-aurora.png',
      sizes: Array.isArray(data.sizes) && data.sizes.length ? data.sizes : DEFAULT_SIZES.slice(),
      desc: data.desc || '',
      createdAt: now()
    };
    list.unshift(product);
    saveProducts(list);
    return product;
  }

  function updateProduct(id, patch) {
    const list = getProducts();
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    list[idx] = Object.assign({}, list[idx], patch);
    saveProducts(list);
    return list[idx];
  }

  function deleteProduct(id) {
    const list = getProducts().filter((p) => p.id !== id);
    saveProducts(list);
  }

  function getCategories() {
    return slugCategory(getProducts());
  }

  /* ---------- users & auth ---------- */
  function getUsers() { return readLocal(KEYS.users, []); }
  function saveUsers(list) { return writeLocal(KEYS.users, list); }

  function getUser() {
    const session = readLocal(KEYS.session, null);
    if (!session || !session.id) return null;
    const user = getUsers().find((u) => u.id === session.id);
    if (!user) {
      localStorage.removeItem(KEYS.session);
      return null;
    }
    return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
  }

  async function signup(input) {
    const name = String(input.name || '').trim();
    const email = String(input.email || '').trim().toLowerCase();
    const password = String(input.password || '');

    if (name.length < 2) throw new Error('Please enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Enter a valid email address.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');

    const users = getUsers();
    if (users.some((u) => u.email === email)) throw new Error('An account with this email already exists.');

    const salt = randomSalt(24);
    const user = {
      id: uid('u'),
      name,
      email,
      salt,
      passwordHash: await hashPassword(password, salt),
      createdAt: now()
    };
    users.push(user);
    saveUsers(users);
    writeLocal(KEYS.session, { id: user.id, at: Date.now() });
    return getUser();
  }

  async function login(emailInput, passwordInput) {
    const email = String(emailInput || '').trim().toLowerCase();
    const password = String(passwordInput || '');
    const user = getUsers().find((u) => u.email === email);
    if (!user) throw new Error('No account found with that email.');
    const hash = await hashPassword(password, user.salt);
    if (hash !== user.passwordHash) throw new Error('Incorrect password. Please try again.');
    writeLocal(KEYS.session, { id: user.id, at: Date.now() });
    return getUser();
  }

  function logout() {
    localStorage.removeItem(KEYS.session);
  }

  /* ---------- cart ---------- */
  function getCart() { return readLocal(KEYS.cart, []); }
  function saveCart(cart) { return writeLocal(KEYS.cart, cart); }

  function addToCart(productId, size, qty) {
    const amount = Math.max(1, Number(qty) || 1);
    const product = getProduct(productId);
    if (!product) throw new Error('This product no longer exists.');
    if (product.stock === 0) throw new Error('This pair is sold out.');

    const cart = getCart();
    const existing = cart.find((i) => i.id === productId && i.size === Number(size));
    const currentQty = existing ? existing.qty : 0;
    if (currentQty + amount > product.stock) throw new Error('Only ' + product.stock + ' pairs left in stock.');

    if (existing) existing.qty += amount;
    else cart.push({ id: productId, size: Number(size), qty: amount });
    saveCart(cart);
    return cart;
  }

  function updateCartQty(index, delta) {
    const cart = getCart();
    const item = cart[index];
    if (!item) return cart;
    const next = item.qty + Number(delta);
    if (next <= 0) {
      cart.splice(index, 1);
    } else {
      const product = getProduct(item.id);
      if (product && next > product.stock) throw new Error('Only ' + product.stock + ' pairs available.');
      item.qty = next;
    }
    saveCart(cart);
    return cart;
  }

  function removeCartItem(index) {
    const cart = getCart();
    cart.splice(index, 1);
    saveCart(cart);
    return cart;
  }

  function clearCart() { saveCart([]); }

  function cartLines() {
    return getCart().map((item) => {
      const product = getProduct(item.id);
      return product ? { id: item.id, size: item.size, qty: item.qty, product } : null;
    }).filter(Boolean);
  }

  function cartTotals(lines) {
    const list = Array.isArray(lines) ? lines : cartLines();
    const subtotal = list.reduce((sum, l) => sum + l.product.price * l.qty, 0);
    const count = list.reduce((sum, l) => sum + l.qty, 0);
    const shipping = subtotal === 0 ? 0 : (subtotal >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE);
    return { subtotal, shipping, total: subtotal + shipping, count };
  }

  /* ---------- orders ---------- */
  function getOrders() { return readLocal(KEYS.orders, []); }
  function saveOrders(list) { return writeLocal(KEYS.orders, list); }

  function getMyOrders() {
    const user = getUser();
    if (!user) return [];
    return getOrders().filter((o) => o.userId === user.id);
  }

  function newOrderId() {
    let id;
    do {
      id = 'SH-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    } while (getOrders().some((o) => o.id === id));
    return id;
  }

  function placeOrder(customer, payment, paymentRef) {
    const user = getUser();
    if (!user) throw new Error('Please sign in to place your order.');

    const lines = cartLines();
    if (!lines.length) throw new Error('Your bag is empty.');

    const products = getProducts();
    lines.forEach((line) => {
      const fresh = products.find((p) => p.id === line.id);
      if (!fresh) throw new Error('"' + line.product.name + '" is no longer available.');
      if (fresh.stock < line.qty) throw new Error('"' + line.product.name + '" only has ' + fresh.stock + ' left.');
    });

    const totals = cartTotals(lines);
    const items = lines.map((l) => ({
      id: l.id,
      name: l.product.name,
      brand: l.product.brand,
      image: l.product.image,
      size: l.size,
      qty: l.qty,
      price: l.product.price
    }));

    const order = {
      id: newOrderId(),
      userId: user.id,
      customer: {
        name: String(customer.name || '').trim(),
        email: String(customer.email || '').trim(),
        phone: String(customer.phone || '').trim(),
        address: String(customer.address || '').trim(),
        city: String(customer.city || '').trim(),
        postal: String(customer.postal || '').trim(),
        notes: String(customer.notes || '').trim()
      },
      items,
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      total: totals.total,
      payment: payment === 'bank' ? 'bank' : 'cod',
      paymentRef: String(paymentRef || '').trim(),
      status: payment === 'bank' ? 'Pending payment' : 'Processing',
      createdAt: now()
    };

    items.forEach((item) => {
      const product = products.find((p) => p.id === item.id);
      if (product) product.stock = Math.max(0, product.stock - item.qty);
    });
    saveProducts(products);

    const orders = getOrders();
    orders.unshift(order);
    saveOrders(orders);
    clearCart();
    return order;
  }

  function updateOrderStatus(id, status) {
    if (!ORDER_STATUSES.includes(status)) return null;
    const orders = getOrders();
    const order = orders.find((o) => o.id === id);
    if (!order) return null;
    order.status = status;
    saveOrders(orders);
    return order;
  }

  function updateOrderPaymentRef(id, ref) {
    const orders = getOrders();
    const order = orders.find((o) => o.id === id);
    if (!order) return null;
    order.paymentRef = String(ref || '').trim();
    saveOrders(orders);
    return order;
  }

  /* ---------- messages ---------- */
  function getMessages() { return readLocal(KEYS.messages, []); }
  function saveMessages(list) { return writeLocal(KEYS.messages, list); }

  function addMessage(input) {
    const list = getMessages();
    const message = {
      id: uid('m'),
      type: input.type === 'newsletter' ? 'newsletter' : 'contact',
      name: String(input.name || '').trim(),
      email: String(input.email || '').trim(),
      subject: String(input.subject || '').trim(),
      message: String(input.message || '').trim(),
      read: false,
      createdAt: now()
    };
    list.unshift(message);
    saveMessages(list);
    return message;
  }

  function markMessageRead(id, read) {
    const list = getMessages();
    const message = list.find((m) => m.id === id);
    if (message) message.read = Boolean(read);
    saveMessages(list);
  }

  function deleteMessage(id) {
    saveMessages(getMessages().filter((m) => m.id !== id));
  }

  /* ---------- admin ---------- */
  function adminLogin(username, password) {
    const ok = String(username || '').trim() === ADMIN_USERNAME && String(password || '') === ADMIN_PASSWORD;
    if (ok) {
      try {
        sessionStorage.setItem(ADMIN_KEY, JSON.stringify({ user: ADMIN_USERNAME, at: Date.now() }));
      } catch (err) {
        console.warn('Admin session could not be saved', err);
      }
    }
    return ok;
  }

  function isAdmin() {
    try {
      return Boolean(sessionStorage.getItem(ADMIN_KEY));
    } catch (err) {
      return false;
    }
  }

  function adminLogout() {
    try { sessionStorage.removeItem(ADMIN_KEY); } catch (err) { /* ignore */ }
  }

  /* ---------- export ---------- */
  global.Store = {
    ADMIN_USERNAME,
    FREE_SHIPPING_MIN,
    SHIPPING_FEE,
    ORDER_STATUSES,
    DEFAULT_SIZES,
    init,
    money,
    esc,
    getProducts,
    getProduct,
    addProduct,
    updateProduct,
    deleteProduct,
    getCategories,
    getUsers,
    getUser,
    signup,
    login,
    logout,
    getCart,
    addToCart,
    updateCartQty,
    removeCartItem,
    clearCart,
    cartLines,
    cartTotals,
    getOrders,
    getMyOrders,
    placeOrder,
    updateOrderStatus,
    updateOrderPaymentRef,
    getMessages,
    addMessage,
    markMessageRead,
    deleteMessage,
    adminLogin,
    isAdmin,
    adminLogout
  };
})(window);
