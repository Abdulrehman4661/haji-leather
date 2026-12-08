/* ==========================================================================
   PELLEPELLECLUB — COLLECTION STOREFRONT & PAYONEER CHECKOUT LOGIC
   ========================================================================== */

(function () {
  'use strict';

  const products = Array.isArray(window.HAJI_PRODUCTS) ? window.HAJI_PRODUCTS : [];
  const WA_NUMBER = '923046251824';
  const STORAGE_CART_KEY = 'pellepelleclub_cart_v1';

  // URL parameter check (?page=2 support)
  const urlParams = new URLSearchParams(window.location.search);
  const initialPage = urlParams.get('page') === '2' ? '2' : (urlParams.get('page') === '1' ? '1' : 'all');

  const state = {
    page: initialPage,
    category: 'all',
    priceRange: 'all',
    onSaleOnly: false,
    sortBy: initialPage === '2' ? 'featured' : 'featured',
    searchQuery: '',
    cart: JSON.parse(localStorage.getItem(STORAGE_CART_KEY) || '[]'),
    selectedSizes: {},
    activeModalProduct: null,
    modalQty: 1
  };

  // DOM Elements
  const gridEl = document.getElementById('product-grid');
  const emptyEl = document.getElementById('collection-empty');
  const countLabelEl = document.getElementById('product-count-label');
  const sortSelect = document.getElementById('sort-select');
  const activeFiltersBar = document.getElementById('active-filters-bar');
  const loadPreviousWrap = document.getElementById('load-previous-wrap');
  const loadPreviousBtn = document.getElementById('load-previous-btn');
  const pagePills = document.querySelectorAll('.page-pill');
  const pagBtns = document.querySelectorAll('.pag-btn');

  // Drawers & Backdrop
  const backdrop = document.getElementById('drawer-backdrop');
  const mobileDrawer = document.getElementById('mobile-drawer');
  const filtersDrawer = document.getElementById('filters-drawer');
  const cartDrawer = document.getElementById('cart-drawer');

  // Search Elements
  const searchToggleBtn = document.getElementById('search-toggle-btn');
  const searchDrawer = document.getElementById('header-search-drawer');
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const closeSearchBtn = document.getElementById('close-search-btn');

  // Cart Elements
  const cartCountBadge = document.getElementById('cart-count');
  const cartDrawerCount = document.getElementById('cart-drawer-count');
  const cartItemsList = document.getElementById('cart-items-list');
  const cartSubtotalEl = document.getElementById('cart-subtotal');
  const cartTotalEl = document.getElementById('cart-total');

  // Modals
  const productModal = document.getElementById('product-modal');
  const checkoutModal = document.getElementById('checkout-modal');
  const sizeGuideModal = document.getElementById('size-guide-modal');

  // Global Copy Utility
  window.copyText = function (text, btn) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (btn) {
      const orig = btn.textContent;
      btn.textContent = 'Copied ✓';
      setTimeout(() => { btn.textContent = orig; }, 1600);
    }
    showToast(`Copied: ${text}`);
  };

  function formatMoney(num) {
    return '$' + Number(num).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + ' USD';
  }

  function showToast(msg) {
    const toast = document.getElementById('toast-msg');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2400);
  }

  // Drawer Management
  function closeAllDrawers() {
    [mobileDrawer, filtersDrawer, cartDrawer].forEach(d => d && d.classList.remove('open'));
    if (backdrop) backdrop.classList.remove('open');
    document.body.style.overflow = '';
  }

  function openDrawer(drawer) {
    closeAllDrawers();
    if (drawer) {
      drawer.classList.add('open');
      if (backdrop) backdrop.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
  }

  // Filtering & Sorting
  function getFilteredProducts() {
    let list = products.slice();

    if (state.page === '1') {
      list = list.filter(p => p.page === 1);
    } else if (state.page === '2') {
      list = list.filter(p => p.page === 2);
    }

    if (state.category !== 'all') {
      list = list.filter(p => p.category === state.category);
    }

    if (state.priceRange === 'under-1300') {
      list = list.filter(p => p.price < 1300);
    } else if (state.priceRange === '1300-1500') {
      list = list.filter(p => p.price >= 1300 && p.price <= 1500);
    } else if (state.priceRange === 'over-1500') {
      list = list.filter(p => p.price > 1500);
    }

    if (state.onSaleOnly) {
      list = list.filter(p => p.discountPct > 0);
    }

    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    }

    if (state.sortBy === 'page2-first') {
      list.sort((a, b) => (b.page - a.page));
    } else if (state.sortBy === 'price-asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (state.sortBy === 'price-desc') {
      list.sort((a, b) => b.price - a.price);
    } else if (state.sortBy === 'alpha-asc') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (state.sortBy === 'discount-desc') {
      list.sort((a, b) => b.discountPct - a.discountPct);
    }

    return list;
  }

  function renderActiveFilters() {
    if (!activeFiltersBar) return;
    const chips = [];
    if (state.category !== 'all') {
      chips.push({ label: state.category, clear: () => { state.category = 'all'; syncFilterInputs(); renderProducts(); } });
    }
    if (state.priceRange !== 'all') {
      const map = { 'under-1300': 'Under $1,300', '1300-1500': '$1,300 – $1,500', 'over-1500': 'Above $1,500' };
      chips.push({ label: map[state.priceRange], clear: () => { state.priceRange = 'all'; syncFilterInputs(); renderProducts(); } });
    }
    if (state.onSaleOnly) {
      chips.push({ label: 'On Sale Only', clear: () => { state.onSaleOnly = false; syncFilterInputs(); renderProducts(); } });
    }
    if (state.searchQuery.trim()) {
      chips.push({ label: `Search: "${state.searchQuery.trim()}"`, clear: () => { state.searchQuery = ''; if (searchInput) searchInput.value = ''; renderProducts(); } });
    }

    if (chips.length === 0) {
      activeFiltersBar.style.display = 'none';
      activeFiltersBar.innerHTML = '';
      return;
    }

    activeFiltersBar.style.display = 'flex';
    activeFiltersBar.innerHTML = '';
    chips.forEach(chip => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'active-filter-chip';
      btn.innerHTML = `<span>${chip.label}</span> <strong>&times;</strong>`;
      btn.addEventListener('click', chip.clear);
      activeFiltersBar.appendChild(btn);
    });
  }

  function syncFilterInputs() {
    document.querySelectorAll('input[name="filterCat"]').forEach(r => {
      r.checked = (r.value === state.category);
    });
    document.querySelectorAll('input[name="filterPrice"]').forEach(r => {
      r.checked = (r.value === state.priceRange);
    });
    const saleCheck = document.getElementById('filter-on-sale');
    if (saleCheck) saleCheck.checked = state.onSaleOnly;
  }

  function updatePageButtons() {
    pagePills.forEach(pill => {
      pill.classList.toggle('active', pill.getAttribute('data-page') === state.page);
    });
    pagBtns.forEach(btn => {
      const target = btn.getAttribute('data-page-target');
      if (target === state.page) {
        btn.classList.remove('button--outlined');
        btn.classList.add('button--filled');
      } else {
        btn.classList.remove('button--filled');
        btn.classList.add('button--outlined');
      }
    });
    if (loadPreviousWrap) {
      loadPreviousWrap.style.display = state.page === '2' ? 'flex' : 'none';
    }
  }

  function renderProducts() {
    if (!gridEl) return;
    const list = getFilteredProducts();
    updatePageButtons();
    renderActiveFilters();

    if (countLabelEl) {
      countLabelEl.textContent = `${list.length} product${list.length === 1 ? '' : 's'}`;
    }

    if (list.length === 0) {
      gridEl.innerHTML = '';
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';

    gridEl.innerHTML = list.map(product => {
      const selectedSize = state.selectedSizes[product.id] || product.sizes[2] || product.sizes[0] || 'L';
      const discountBadge = product.discountPct > 0
        ? `<span class="product-card__badge">${product.discountPct}% off</span>`
        : '';
      const compareHtml = product.originalPrice
        ? `<s class="price-compare">${formatMoney(product.originalPrice)}</s>`
        : '';
      const sizeButtons = product.sizes.slice(0, 6).map(sz =>
        `<button type="button" class="card-size-btn ${sz === selectedSize ? 'selected' : ''}" data-pid="${product.id}" data-size="${sz}">${sz}</button>`
      ).join('');
      const waText = encodeURIComponent(`Hello PellePelleClub! I am interested in "${product.name}" (Size ${selectedSize}) priced at ${formatMoney(product.price)}.`);

      return `
        <article class="product-card" data-pid="${product.id}">
          <div class="product-card__media" data-quick-view="${product.id}">
            <img src="${product.image}" alt="${product.name}" class="primary-img" loading="lazy">
            ${product.hoverImage && product.hoverImage !== product.image ? `<img src="${product.hoverImage}" alt="${product.name} alternate view" class="hover-img" loading="lazy">` : ''}
            <div class="product-card__quick-bar">
              <button type="button" class="quick-view-btn" data-quick-view="${product.id}">Quick View</button>
            </div>
          </div>
          <div class="product-card__content">
            <div class="product-card__title-row">
              <h3 class="product-card__title" data-quick-view="${product.id}">${product.name}</h3>
              ${discountBadge}
            </div>
            <div class="product-card__price-row">
              ${compareHtml}
              <span class="price-current">${formatMoney(product.price)}</span>
            </div>
            <div class="product-card__sizes">
              ${sizeButtons}
            </div>
            <div class="product-card__add-row">
              <button type="button" class="card-add-btn" data-add-id="${product.id}">Add to Bag</button>
              <a href="https://wa.me/${WA_NUMBER}?text=${waText}" target="_blank" rel="noopener noreferrer" class="card-wa-btn" title="Inquire on WhatsApp" aria-label="WhatsApp Inquiry">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2zM12.05 20.2c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c.02 4.54-3.68 8.23-8.22 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43s-.56-1.34-.76-1.84c-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.44.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.01 2.56c.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.53.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.07-.12-.23-.19-.48-.31z"/></svg>
              </a>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  // Cart Functions
  function saveCart() {
    localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(state.cart));
  }

  function addToCart(productId, size, qty = 1) {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    const chosenSize = size || state.selectedSizes[productId] || product.sizes[2] || product.sizes[0] || 'L';

    const existing = state.cart.find(item => item.id === productId && item.size === chosenSize);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.image,
        size: chosenSize,
        qty
      });
    }

    saveCart();
    renderCart();
    openDrawer(cartDrawer);
    showToast(`Added ${product.name} (${chosenSize}) to bag`);
  }

  function renderCart() {
    const totalCount = state.cart.reduce((sum, item) => sum + item.qty, 0);
    const subtotal = state.cart.reduce((sum, item) => sum + item.price * item.qty, 0);

    if (cartCountBadge) cartCountBadge.textContent = totalCount;
    if (cartDrawerCount) cartDrawerCount.textContent = totalCount;
    if (cartSubtotalEl) cartSubtotalEl.textContent = formatMoney(subtotal);
    if (cartTotalEl) cartTotalEl.textContent = formatMoney(subtotal);

    const coTotalEl = document.getElementById('co-total');
    if (coTotalEl) coTotalEl.textContent = formatMoney(subtotal);

    if (!cartItemsList) return;
    if (state.cart.length === 0) {
      cartItemsList.innerHTML = `<div class="cart-empty">Your bag is currently empty. Select a Pelle Pelle jacket to begin.</div>`;
      return;
    }

    cartItemsList.innerHTML = state.cart.map((item, idx) => `
      <div class="cart-item">
        <img src="${item.image}" alt="${item.name}">
        <div>
          <div class="cart-item-title">${item.name}</div>
          <div class="cart-item-meta">Size: ${item.size} • ${formatMoney(item.price)}</div>
          <div class="cart-item-controls">
            <div class="qty-mini">
              <button type="button" data-cart-dec="${idx}" aria-label="Decrease">−</button>
              <span>${item.qty}</span>
              <button type="button" data-cart-inc="${idx}" aria-label="Increase">+</button>
            </div>
            <button type="button" class="cart-remove-btn" data-cart-rem="${idx}">Remove</button>
          </div>
        </div>
      </div>
    `).join('');
  }

  // Product Quick View Modal
  function openProductModal(productId) {
    const product = products.find(p => p.id === productId);
    if (!product || !productModal) return;

    state.activeModalProduct = product;
    state.modalQty = 1;

    const chosenSize = state.selectedSizes[product.id] || product.sizes[2] || product.sizes[0] || 'L';
    state.selectedSizes[product.id] = chosenSize;

    document.getElementById('pm-main-img').src = product.image;
    document.getElementById('pm-title').textContent = product.name;
    document.getElementById('pm-price').textContent = formatMoney(product.price);
    document.getElementById('pm-desc').textContent = product.description;
    document.getElementById('pm-selected-size').textContent = chosenSize;
    document.getElementById('pm-qty-val').textContent = '1';

    const compareEl = document.getElementById('pm-compare');
    const badgeEl = document.getElementById('pm-badge');
    if (product.originalPrice) {
      compareEl.textContent = formatMoney(product.originalPrice);
      compareEl.style.display = 'inline';
      badgeEl.textContent = `${product.discountPct}% OFF`;
      badgeEl.style.display = 'inline-block';
    } else {
      compareEl.style.display = 'none';
      badgeEl.style.display = 'none';
    }

    const thumbsWrap = document.getElementById('pm-thumbs');
    const imgs = (product.images && product.images.length) ? product.images : [product.image];
    thumbsWrap.innerHTML = imgs.map((src, i) => `
      <div class="pm-thumb ${i === 0 ? 'active' : ''}" data-thumb-src="${src}">
        <img src="${src}" alt="Gallery ${i + 1}">
      </div>
    `).join('');

    const sizesWrap = document.getElementById('pm-size-grid');
    sizesWrap.innerHTML = product.sizes.map(sz => `
      <button type="button" class="pm-size-pill ${sz === chosenSize ? 'active' : ''}" data-pm-size="${sz}">${sz}</button>
    `).join('');

    const waBtn = document.getElementById('pm-wa-btn');
    waBtn.href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(`Hello PellePelleClub! I want to order "${product.name}" (Size ${chosenSize}) — ${formatMoney(product.price)}`)}`;

    productModal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeAllModals() {
    [productModal, checkoutModal, sizeGuideModal].forEach(m => m && m.classList.remove('open'));
    document.body.style.overflow = '';
  }

  function openCheckoutModal() {
    closeAllDrawers();
    closeAllModals();
    const total = state.cart.reduce((sum, i) => sum + i.price * i.qty, 0);
    const coTotal = document.getElementById('co-total');
    if (coTotal) coTotal.textContent = formatMoney(total);
    if (checkoutModal) {
      checkoutModal.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
  }

  // Event Listeners
  if (gridEl) {
    gridEl.addEventListener('click', (e) => {
      const sizeBtn = e.target.closest('.card-size-btn');
      if (sizeBtn) {
        const pid = sizeBtn.getAttribute('data-pid');
        const sz = sizeBtn.getAttribute('data-size');
        state.selectedSizes[pid] = sz;
        const card = sizeBtn.closest('.product-card');
        card.querySelectorAll('.card-size-btn').forEach(b => b.classList.toggle('selected', b === sizeBtn));
        return;
      }

      const addBtn = e.target.closest('.card-add-btn');
      if (addBtn) {
        const pid = addBtn.getAttribute('data-add-id');
        addToCart(pid, state.selectedSizes[pid], 1);
        return;
      }

      const qvTrigger = e.target.closest('[data-quick-view]');
      if (qvTrigger) {
        const pid = qvTrigger.getAttribute('data-quick-view');
        openProductModal(pid);
      }
    });
  }

  // Pagination & Page Pills
  pagePills.forEach(pill => {
    pill.addEventListener('click', () => {
      state.page = pill.getAttribute('data-page');
      renderProducts();
    });
  });

  pagBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      state.page = btn.getAttribute('data-page-target');
      renderProducts();
      document.getElementById('collection-main')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  if (loadPreviousBtn) {
    loadPreviousBtn.addEventListener('click', () => {
      state.page = 'all';
      renderProducts();
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      state.sortBy = sortSelect.value;
      renderProducts();
    });
  }

  // Nav category filters
  document.querySelectorAll('[data-cat-filter]').forEach(link => {
    link.addEventListener('click', () => {
      const cat = link.getAttribute('data-cat-filter');
      state.category = cat;
      state.page = 'all';
      syncFilterInputs();
      renderProducts();
      closeAllDrawers();
    });
  });

  // Search Toggle
  if (searchToggleBtn && searchDrawer) {
    searchToggleBtn.addEventListener('click', () => {
      searchDrawer.classList.toggle('open');
      if (searchDrawer.classList.contains('open') && searchInput) {
        searchInput.focus();
      }
    });
  }
  if (closeSearchBtn && searchDrawer) {
    closeSearchBtn.addEventListener('click', () => {
      searchDrawer.classList.remove('open');
    });
  }
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      state.searchQuery = searchInput.value;
      if (clearSearchBtn) clearSearchBtn.style.display = state.searchQuery ? 'inline-block' : 'none';
      if (state.searchQuery.trim()) state.page = 'all';
      renderProducts();
    });
  }
  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      if (searchInput) searchInput.value = '';
      clearSearchBtn.style.display = 'none';
      renderProducts();
    });
  }

  // Drawers
  document.getElementById('mobile-menu-open')?.addEventListener('click', () => openDrawer(mobileDrawer));
  document.getElementById('mobile-menu-close')?.addEventListener('click', closeAllDrawers);
  document.getElementById('open-filters-btn')?.addEventListener('click', () => openDrawer(filtersDrawer));
  document.getElementById('filters-drawer-close')?.addEventListener('click', closeAllDrawers);
  document.getElementById('cart-drawer-open')?.addEventListener('click', () => openDrawer(cartDrawer));
  document.getElementById('cart-drawer-close')?.addEventListener('click', closeAllDrawers);
  if (backdrop) backdrop.addEventListener('click', closeAllDrawers);

  // Filters Drawer Apply / Reset
  document.getElementById('apply-filters-btn')?.addEventListener('click', () => {
    const cat = document.querySelector('input[name="filterCat"]:checked')?.value || 'all';
    const pr = document.querySelector('input[name="filterPrice"]:checked')?.value || 'all';
    const sale = document.getElementById('filter-on-sale')?.checked || false;
    state.category = cat;
    state.priceRange = pr;
    state.onSaleOnly = sale;
    state.page = 'all';
    closeAllDrawers();
    renderProducts();
  });

  function resetAllFilters() {
    state.category = 'all';
    state.priceRange = 'all';
    state.onSaleOnly = false;
    state.searchQuery = '';
    if (searchInput) searchInput.value = '';
    syncFilterInputs();
    renderProducts();
  }

  document.getElementById('clear-drawer-filters-btn')?.addEventListener('click', () => {
    resetAllFilters();
    closeAllDrawers();
  });
  document.getElementById('reset-all-filters-btn')?.addEventListener('click', resetAllFilters);

  // Cart item actions
  if (cartItemsList) {
    cartItemsList.addEventListener('click', (e) => {
      const dec = e.target.closest('[data-cart-dec]');
      const inc = e.target.closest('[data-cart-inc]');
      const rem = e.target.closest('[data-cart-rem]');
      if (dec) {
        const i = parseInt(dec.getAttribute('data-cart-dec'), 10);
        if (state.cart[i].qty > 1) state.cart[i].qty--;
        else state.cart.splice(i, 1);
        saveCart();
        renderCart();
      } else if (inc) {
        const i = parseInt(inc.getAttribute('data-cart-inc'), 10);
        state.cart[i].qty++;
        saveCart();
        renderCart();
      } else if (rem) {
        const i = parseInt(rem.getAttribute('data-cart-rem'), 10);
        state.cart.splice(i, 1);
        saveCart();
        renderCart();
      }
    });
  }

  // Modal listeners
  document.getElementById('product-modal-close')?.addEventListener('click', closeAllModals);
  document.getElementById('checkout-modal-close')?.addEventListener('click', closeAllModals);
  document.getElementById('size-guide-close')?.addEventListener('click', closeAllModals);
  document.getElementById('nav-size-guide-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    sizeGuideModal?.classList.add('open');
  });
  document.getElementById('mobile-size-guide-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeAllDrawers();
    sizeGuideModal?.classList.add('open');
  });
  document.getElementById('footer-size-guide-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    sizeGuideModal?.classList.add('open');
  });
  document.getElementById('pm-open-size-guide')?.addEventListener('click', () => {
    sizeGuideModal?.classList.add('open');
  });

  [productModal, checkoutModal, sizeGuideModal].forEach(modal => {
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closeAllModals();
    });
  });

  // Product modal internal controls
  document.getElementById('pm-thumbs')?.addEventListener('click', (e) => {
    const thumb = e.target.closest('.pm-thumb');
    if (!thumb) return;
    document.getElementById('pm-main-img').src = thumb.getAttribute('data-thumb-src');
    document.querySelectorAll('.pm-thumb').forEach(t => t.classList.toggle('active', t === thumb));
  });

  document.getElementById('pm-size-grid')?.addEventListener('click', (e) => {
    const pill = e.target.closest('.pm-size-pill');
    if (!pill || !state.activeModalProduct) return;
    const sz = pill.getAttribute('data-pm-size');
    state.selectedSizes[state.activeModalProduct.id] = sz;
    document.getElementById('pm-selected-size').textContent = sz;
    document.querySelectorAll('.pm-size-pill').forEach(p => p.classList.toggle('active', p === pill));
  });

  document.getElementById('pm-qty-minus')?.addEventListener('click', () => {
    if (state.modalQty > 1) {
      state.modalQty--;
      document.getElementById('pm-qty-val').textContent = state.modalQty;
    }
  });
  document.getElementById('pm-qty-plus')?.addEventListener('click', () => {
    state.modalQty++;
    document.getElementById('pm-qty-val').textContent = state.modalQty;
  });
  document.getElementById('pm-add-btn')?.addEventListener('click', () => {
    if (!state.activeModalProduct) return;
    const pid = state.activeModalProduct.id;
    closeAllModals();
    addToCart(pid, state.selectedSizes[pid], state.modalQty);
  });

  // Checkout triggers
  document.getElementById('open-checkout-modal-btn')?.addEventListener('click', openCheckoutModal);
  document.getElementById('open-payoneer-checkout-btn')?.addEventListener('click', openCheckoutModal);

  document.getElementById('cart-wa-btn')?.addEventListener('click', () => {
    if (state.cart.length === 0) {
      showToast('Your bag is empty');
      return;
    }
    const summary = state.cart.map(i => `• ${i.name} (Size: ${i.size}) x${i.qty} = ${formatMoney(i.price * i.qty)}`).join('\n');
    const total = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
    const msg = `Hello PellePelleClub! I would like to order via Payoneer:\n\n${summary}\n\nTotal: ${formatMoney(total)}`;
    window.open(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`, '_blank');
  });

  document.getElementById('co-proof-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    const lbl = document.getElementById('co-proof-label');
    if (lbl && file) {
      lbl.textContent = `Attached: ${file.name} ✓`;
    }
  });

  document.getElementById('checkout-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('co-name').value.trim();
    const email = document.getElementById('co-email').value.trim();
    const phone = document.getElementById('co-phone').value.trim();
    const country = document.getElementById('co-country').value.trim();
    const city = document.getElementById('co-city').value.trim();
    const address = document.getElementById('co-address').value.trim();
    const proof = document.getElementById('co-proof-file')?.files?.[0]?.name || 'Will send via WhatsApp';

    const orderId = 'PPC-' + Math.floor(1000 + Math.random() * 9000);
    const itemsText = state.cart.length
      ? state.cart.map(i => `• ${i.name} (${i.size}) x${i.qty} — ${formatMoney(i.price * i.qty)}`).join('\n')
      : '• Direct Payoneer Order Inquiry';
    const total = state.cart.reduce((s, i) => s + i.price * i.qty, 0);

    const waMsg = `NEW PELLEPELLECLUB ORDER (${orderId})\n` +
      `Payment: Payoneer / Citibank (USA) Direct Transfer\n\n` +
      `Items:\n${itemsText}\n` +
      `Total: ${formatMoney(total)}\n\n` +
      `Customer: ${name}\nEmail: ${email}\nPhone: ${phone}\nAddress: ${address}, ${city}, ${country}\nProof: ${proof}`;

    window.open(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(waMsg)}`, '_blank');
    closeAllModals();
    showToast(`Order ${orderId} prepared! Opening WhatsApp...`);
  });

  // Newsletter submit
  document.getElementById('newsletter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('newsletter-email');
    if (inp && inp.value) {
      showToast('Subscribed to PellePelleClub updates!');
      inp.value = '';
    }
  });

  // Boot
  renderProducts();
  renderCart();
})();
