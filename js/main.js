'use strict';

/**
 * Fender · лабораторная работа №4 (основа — сайт из лабораторных №2–3)
 * Содержание:
 *  1. Вспомогательные функции
 *  2. Шапка и бургер-меню
 *  3. Модальные окна
 *  4. Всплывающие уведомления (toast) и плашка «нет сети»
 *  5. Каталог: GET /rest/v1/products, лоадер, кэш на случай отсутствия сети
 *  6. Дилеры: GET /rest/v1/dealers
 *  7. Обновления в реальном времени (Supabase Realtime)
 *  8. Корзина
 *  9. Фильтры и поиск
 * 10. Формы: проверка и отправка POST /rest/v1/rpc/… без перезагрузки страницы
 */
(() => {
  /* ---------- 1. Вспомогательные функции ---------- */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const html = document.documentElement;

  // Если api.js не загрузился, сайт всё равно работает на данных из HTML
  const API = window.FenderAPI || {
    configured: false,
    get: async () => { throw new Error('Клиент API не загрузился'); },
    rpc: async () => { throw new Error('Клиент API не загрузился'); },
    live: () => null,
    formatPrice: (value) => `${new Intl.NumberFormat('ru-RU').format(value)} ₸`,
  };
  const { formatPrice } = API;
  const timeFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  const storage = {
    read(key, fallback) {
      try {
        const value = JSON.parse(localStorage.getItem(key));
        return value === null ? fallback : value;
      } catch (error) {
        return fallback;
      }
    },
    write(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        /* хранилище недоступно (приватный режим) — просто не сохраняем */
      }
    },
  };

  /* ---------- 2. Шапка и бургер-меню ---------- */
  const header = $('#site-header');
  const burger = $('#burger');
  const nav = $('#main-nav');

  const updateHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 40);

  const setMenu = (isOpen) => {
    burger.setAttribute('aria-expanded', String(isOpen));
    burger.setAttribute('aria-label', isOpen ? 'Закрыть меню' : 'Открыть меню');
    nav.classList.toggle('is-open', isOpen);
    html.classList.toggle('menu-open', isOpen);
  };

  window.addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a, button')) {
      setMenu(false);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setMenu(false);
    }
  });
  window.matchMedia('(min-width: 1024px)').addEventListener('change', (event) => {
    if (event.matches) {
      setMenu(false);
    }
  });

  /* ---------- 3. Модальные окна ---------- */
  const openModal = (id) => {
    const dialog = document.getElementById(id);
    if (!dialog || dialog.open) {
      return;
    }
    dialog.showModal();
    html.classList.add('is-locked');
  };

  $$('dialog.modal').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
    dialog.addEventListener('close', () => {
      if (!$('dialog.modal[open]')) {
        html.classList.remove('is-locked');
      }
    });
    $$('[data-close-modal]', dialog).forEach((button) => {
      button.addEventListener('click', () => dialog.close());
    });
  });

  $$('[data-open-modal]').forEach((button) => {
    button.addEventListener('click', () => openModal(button.dataset.openModal));
  });

  const showMessage = (title, text) => {
    $('#message-title').textContent = title;
    $('#message-text').textContent = text;
    openModal('message-modal');
  };

  /* ---------- 4. Уведомления и состояние сети ---------- */
  const toasts = $('#toasts');

  /**
   * Всплывающее уведомление.
   * type: 'info' | 'success' | 'error'; action: { label, onClick } — кнопка в уведомлении.
   */
  const showToast = (text, { type = 'info', action = null, duration } = {}) => {
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const message = document.createElement('p');
    message.className = 'toast__text';
    message.textContent = text;
    toast.append(message);

    if (action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'toast__action';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        close();
        action.onClick();
      });
      toast.append(button);
    }

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'toast__close';
    closeButton.setAttribute('aria-label', 'Закрыть уведомление');
    closeButton.textContent = '×';
    toast.append(closeButton);

    function close() {
      toast.classList.remove('is-visible');
      setTimeout(() => toast.remove(), 250);
    }
    closeButton.addEventListener('click', close);

    // показываем не больше трёх уведомлений одновременно
    while (toasts.children.length >= 3) {
      toasts.firstElementChild.remove();
    }
    toasts.append(toast);
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    setTimeout(close, duration || (type === 'error' ? 7000 : 3500));
    return toast;
  };

  const netBanner = $('#net-banner');
  const updateNetwork = () => {
    netBanner.hidden = navigator.onLine;
    html.classList.toggle('is-offline', !navigator.onLine);
  };

  window.addEventListener('offline', () => {
    updateNetwork();
    showToast('Пропало подключение к интернету. Данные сохранены, корзина не пропадёт.', { type: 'error' });
  });
  window.addEventListener('online', () => {
    updateNetwork();
    showToast('Связь восстановлена. Обновляем каталог…', { type: 'success' });
    loadProducts({ silent: true });
  });
  updateNetwork();

  /* ---------- 5. Каталог ---------- */
  const CATALOG_KEY = 'fender-catalog-v4';
  const cardsRoot = $('#cards');
  const cardTemplate = $('#card-template');
  const cardsLoader = $('#cards-loader');
  const cardsError = $('#cards-error');
  const products = new Map(); // slug → товар

  const stockText = (stock) => {
    if (stock === undefined || stock === null) return '';
    if (stock <= 0) return 'Нет в наличии';
    if (stock <= 2) return `Осталось ${stock} шт. — успейте купить`;
    return `В наличии: ${stock} шт.`;
  };

  // Каталог по умолчанию берём из HTML (на случай, если сервер недоступен и кэша нет)
  const readProductsFromMarkup = () => {
    $$('[data-product]', cardsRoot).forEach((item) => {
      products.set(item.dataset.id, {
        slug: item.dataset.id,
        name: $('.card__title', item).textContent.trim(),
        type: item.dataset.type,
        description: $('.card__text', item).textContent.trim(),
        price: Number($('data', item).value),
        stock: null,
        image: $('.card__img', item).getAttribute('src'),
      });
    });
  };
  readProductsFromMarkup();

  const fillCard = (item, product) => {
    const image = $('.card__img', item);
    const price = $('data', item);
    const button = $('[data-add]', item);
    const stock = $('[data-stock]', item);
    const soldOut = product.stock !== null && product.stock <= 0;

    item.dataset.id = product.slug;
    item.dataset.type = product.type;
    item.classList.toggle('is-sold-out', soldOut);
    if (image.getAttribute('src') !== product.image) {
      image.classList.remove('is-broken');
      image.src = product.image || 'images/logo.png';
    }
    image.alt = `${product.type === 'bass' ? 'Бас-гитара' : 'Электрогитара'} Fender ${product.name}`;
    $('.card__title', item).textContent = product.name;
    $('.card__text', item).textContent = product.description;
    price.value = String(product.price);
    price.textContent = formatPrice(product.price);
    if (stock) {
      stock.textContent = stockText(product.stock);
      stock.classList.toggle('is-low', product.stock !== null && product.stock > 0 && product.stock <= 2);
      stock.classList.toggle('is-out', soldOut);
    }
    button.dataset.add = product.slug;
    button.disabled = soldOut;
    button.textContent = soldOut ? 'SOLD OUT' : 'BUY NOW';
    button.setAttribute('aria-label', soldOut ? `${product.name}: нет в наличии` : `Купить ${product.name}`);
  };

  const buildCard = (product) => {
    const item = cardTemplate.content.firstElementChild.cloneNode(true);
    $('.card__img', item).addEventListener('error', (event) => event.target.classList.add('is-broken'));
    fillCard(item, product);
    return item;
  };

  const renderProducts = (list) => {
    products.clear();
    list.forEach((product) => products.set(product.slug, product));
    cardsRoot.replaceChildren(...list.map(buildCard));

    // цена на первом экране тоже из базы
    const heroButton = $('.btn--hero');
    const hero = products.get(heroButton.dataset.add);
    if (hero) {
      const heroPrice = $('[data-hero-price]');
      heroPrice.value = String(hero.price);
      heroPrice.textContent = formatPrice(hero.price);
      heroButton.disabled = hero.stock !== null && hero.stock <= 0;
      heroButton.textContent = heroButton.disabled ? 'SOLD OUT' : 'BUY NOW';
    }

    applyFilter($('[data-filter-group="products"]'));
    cart = readCart();
    renderCart();
    renderSearch();
  };

  const showCatalogError = (text) => {
    $('#cards-error-text').textContent = text;
    cardsError.hidden = false;
  };

  let loadingProducts = false;

  /** GET-запрос каталога. silent — без лоадера (обновление в фоне). */
  async function loadProducts({ silent = false } = {}) {
    if (loadingProducts) {
      return;
    }
    loadingProducts = true;
    cardsError.hidden = true;
    if (!silent) {
      cardsLoader.hidden = false;
      cardsRoot.setAttribute('aria-busy', 'true');
      cardsRoot.classList.add('is-loading');
    }

    try {
      const list = await API.get('/products?select=id,slug,name,type,description,price,stock,image&is_active=eq.true&order=sort.asc,id.asc');
      if (!Array.isArray(list)) {
        throw new Error('Сервер вернул неожиданный ответ');
      }
      renderProducts(list);
      storage.write(CATALOG_KEY, { savedAt: Date.now(), list });
      if (list.length === 0) {
        showCatalogError('В каталоге пока нет товаров. Загляните позже!');
      }
    } catch (error) {
      const cached = storage.read(CATALOG_KEY, null);
      if (cached && Array.isArray(cached.list) && cached.list.length) {
        renderProducts(cached.list);
        showToast(`${error.message} Показан каталог, сохранённый ${timeFormat.format(cached.savedAt)}.`, {
          type: 'error',
          action: { label: 'Повторить', onClick: () => loadProducts() },
        });
      } else if (!silent) {
        showCatalogError(`${error.message} Ниже — витрина без актуальных остатков.`);
        showToast(error.message, { type: 'error', action: { label: 'Повторить', onClick: () => loadProducts() } });
      }
    } finally {
      loadingProducts = false;
      cardsLoader.hidden = true;
      cardsRoot.removeAttribute('aria-busy');
      cardsRoot.classList.remove('is-loading');
    }
  }

  $('#cards-retry').addEventListener('click', () => loadProducts());

  /* ---------- 6. Дилеры ---------- */
  const dealerList = $('#dealer-list');

  const buildDealer = (dealer) => {
    const item = document.createElement('li');
    item.className = 'dealer-list__item';
    item.dataset.type = dealer.city_slug;

    const article = document.createElement('article');
    article.className = 'dealer';

    const city = document.createElement('h3');
    city.className = 'dealer__city';
    city.textContent = dealer.city;

    const address = document.createElement('address');
    address.className = 'dealer__address';
    const phone = document.createElement('a');
    phone.href = `tel:${dealer.phone.replace(/[^\d+]/g, '')}`;
    phone.textContent = dealer.phone;
    const hours = document.createElement('span');
    hours.textContent = dealer.hours;
    address.append(dealer.address, document.createElement('br'), phone, document.createElement('br'), hours);

    const button = document.createElement('button');
    button.className = 'btn btn--outline btn--sm';
    button.type = 'button';
    button.dataset.contactCity = dealer.city_slug;
    button.textContent = 'CONTACT';

    article.append(city, address, button);
    item.append(article);
    return item;
  };

  async function loadDealers() {
    try {
      const list = await API.get('/dealers?select=city_slug,city,address,phone,hours&order=id.asc');
      if (Array.isArray(list) && list.length) {
        dealerList.replaceChildren(...list.map(buildDealer));
        applyFilter($('[data-filter-group="dealers"]'));
      }
    } catch (error) {
      // дилеры уже есть в HTML — тихо оставляем их
      console.warn('Дилеры не загрузились:', error.message);
    }
  }

  /* ---------- 7. Обновления в реальном времени ---------- */
  const liveBadge = $('#live-badge');
  let pollTimer = null;

  const startPolling = () => {
    if (pollTimer) return;
    // запасной вариант без WebSocket: обновляем каталог раз в 30 секунд, пока вкладка открыта
    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        loadProducts({ silent: true });
      }
    }, 30000);
  };

  const onProductChange = (table, payload) => {
    const row = payload.new && payload.new.slug ? payload.new : null;
    const old = row ? products.get(row.slug) : null;

    if (!row || !row.is_active) {
      // товар скрыт или удалён — перечитываем каталог целиком
      loadProducts({ silent: true });
      return;
    }
    if (!old) {
      loadProducts({ silent: true });
      showToast(`Новинка в каталоге: ${row.name}`, { type: 'success' });
      return;
    }

    const updated = { ...old, ...row };
    products.set(row.slug, updated);
    const item = $(`[data-product][data-id="${CSS.escape(row.slug)}"]`, cardsRoot);
    if (item) {
      fillCard(item, updated);
      item.classList.remove('is-updated');
      void item.offsetWidth; // перезапуск анимации подсветки
      item.classList.add('is-updated');
    }
    if (old.price !== row.price) {
      showToast(`${row.name}: новая цена ${formatPrice(row.price)}`);
    }
    storage.write(CATALOG_KEY, { savedAt: Date.now(), list: Array.from(products.values()) });
    cart = readCart();
    renderCart();
    renderSearch();
  };

  const startLive = () => {
    const stop = API.live(['products'], onProductChange, (status) => {
      const online = status === 'SUBSCRIBED';
      liveBadge.hidden = !online;
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        startPolling();
      }
    });
    if (!stop && API.configured) {
      startPolling();
    }
  };

  /* ---------- 8. Корзина ---------- */
  const CART_KEY = 'fender-cart-v1';
  const MAX_QTY = 10;

  const maxQty = (product) => (product.stock === null || product.stock === undefined ? MAX_QTY : Math.min(MAX_QTY, product.stock));

  const readCart = () => {
    const saved = storage.read(CART_KEY, {});
    const clean = {};
    Object.keys(saved || {}).forEach((id) => {
      const qty = Number(saved[id]);
      const product = products.get(id);
      if (product && Number.isInteger(qty) && qty > 0 && maxQty(product) > 0) {
        clean[id] = Math.min(qty, maxQty(product));
      }
    });
    return clean;
  };

  const saveCart = () => storage.write(CART_KEY, cart);

  let cart = readCart();

  const cartList = $('#cart-list');
  const cartTemplate = $('#cart-item-template');
  const checkoutForm = $('#checkout-form');
  const checkoutSubmit = $('#checkout-submit');

  const cartSummary = () => {
    const ids = Object.keys(cart).filter((id) => products.has(id));
    return {
      ids,
      count: ids.reduce((sum, id) => sum + cart[id], 0),
      total: ids.reduce((sum, id) => sum + cart[id] * products.get(id).price, 0),
    };
  };

  function renderCart() {
    const { ids, count, total } = cartSummary();

    $$('[data-cart-count]').forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    });

    cartList.replaceChildren(...ids.map((id) => {
      const product = products.get(id);
      const row = cartTemplate.content.firstElementChild.cloneNode(true);
      const image = $('.cart-item__img', row);
      row.dataset.id = id;
      image.src = product.image;
      image.alt = product.name;
      $('.cart-item__name', row).textContent = product.name;
      $('.cart-item__price', row).textContent = `${formatPrice(product.price)} × ${cart[id]} = ${formatPrice(product.price * cart[id])}`;
      $('.qty__value', row).textContent = String(cart[id]);
      const inc = $('[data-action="inc"]', row);
      inc.disabled = cart[id] >= maxQty(product);
      inc.title = inc.disabled ? 'Больше нет на складе' : '';
      return row;
    }));

    $('#cart-empty').hidden = count > 0;
    $('#cart-total-row').hidden = count === 0;
    checkoutForm.hidden = count === 0;
    checkoutSubmit.disabled = count === 0 || checkoutForm.getAttribute('aria-busy') === 'true';
    $('#cart-total').value = String(total);
    $('#cart-total').textContent = formatPrice(total);
  }

  const addToCart = (id) => {
    const product = products.get(id);
    if (!product) {
      return;
    }
    if ((cart[id] || 0) >= maxQty(product)) {
      showToast(maxQty(product) === 0 ? `${product.name}: нет в наличии` : `${product.name}: больше нет на складе`, { type: 'error' });
      return;
    }
    cart[id] = (cart[id] || 0) + 1;
    saveCart();
    renderCart();
    showToast(`${product.name}: добавлено в корзину (${cart[id]} шт.)`, {
      type: 'success',
      action: { label: 'Открыть корзину', onClick: () => openModal('cart-modal') },
    });
  };

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-add]');
    if (button && !button.disabled) {
      addToCart(button.dataset.add);
    }
  });

  cartList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) {
      return;
    }
    const id = button.closest('.cart-item').dataset.id;
    const action = button.dataset.action;
    if (action === 'inc') {
      cart[id] = Math.min(cart[id] + 1, maxQty(products.get(id)));
    } else if (action === 'dec') {
      cart[id] -= 1;
      if (cart[id] <= 0) {
        delete cart[id];
      }
    } else {
      delete cart[id];
    }
    saveCart();
    renderCart();
  });

  renderCart();

  /* ---------- 9. Фильтры и поиск ---------- */
  function applyFilter(group) {
    const filter = $('[data-filter].is-active', group)?.dataset.filter || 'all';
    $$('[data-type]', group.closest('section')).forEach((item) => {
      if (item.matches('[data-filter]')) return;
      item.hidden = filter !== 'all' && item.dataset.type !== filter;
    });
  }

  $$('[data-filter-group]').forEach((group) => {
    group.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-filter]');
      if (!chip) {
        return;
      }
      $$('[data-filter]', group).forEach((button) => {
        const isActive = button === chip;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
      });
      applyFilter(group);
    });
  });

  const contactForm = $('#contact-form');

  // «CONTACT» у дилера: выбираем город в форме и переходим к ней (делегирование — дилеры приходят из API)
  dealerList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-contact-city]');
    if (!button) {
      return;
    }
    $('#contact-city').value = button.dataset.contactCity;
    clearError($('#contact-city').closest('.field'), $('#contact-city'));
    contactForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('#contact-name').focus({ preventScroll: true });
  });

  const searchInput = $('#search-input');
  const searchResults = $('#search-results');

  function renderSearch() {
    const query = searchInput.value.trim().toLowerCase();
    const found = Array.from(products.values()).filter((product) => query === '' || product.name.toLowerCase().includes(query));

    searchResults.replaceChildren(...found.map((product) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      const name = document.createElement('span');
      const price = document.createElement('span');
      button.type = 'button';
      button.className = 'search-results__btn';
      button.dataset.id = product.slug;
      name.textContent = product.name;
      price.textContent = product.stock === 0 ? 'нет в наличии' : formatPrice(product.price);
      button.append(name, price);
      item.append(button);
      return item;
    }));
    $('#search-empty').hidden = found.length > 0;
  }

  searchInput.addEventListener('input', renderSearch);

  searchResults.addEventListener('click', (event) => {
    const button = event.target.closest('[data-id]');
    if (!button) {
      return;
    }
    const card = $(`[data-product][data-id="${CSS.escape(button.dataset.id)}"]`);
    $('#search-modal').close();
    const allChip = $('[data-filter-group="products"] [data-filter="all"]');
    if (!allChip.classList.contains('is-active')) {
      allChip.click();
    }
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('is-highlight');
      setTimeout(() => card.classList.remove('is-highlight'), 2500);
    }
  });

  $('#search-modal').addEventListener('close', () => {
    searchInput.value = '';
    renderSearch();
  });

  renderSearch();

  /* ---------- 10. Формы ---------- */
  const rules = {
    name: (value) => {
      if (value.length < 2) return 'Введите имя (минимум 2 символа)';
      return /^[\p{L}\s'’-]+$/u.test(value) ? '' : 'Имя может содержать только буквы';
    },
    phone: (value) => (/^[78]\d{10}$/.test(value.replace(/\D/g, '')) ? '' : 'Введите телефон в формате +7 700 000 00 00'),
    email: (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? '' : 'Введите корректный email, например name@example.com'),
    text: (value) => (value.length >= 10 ? '' : 'Напишите минимум 10 символов'),
    address: (value) => (value.length >= 6 ? '' : 'Укажите адрес: город, улица, дом'),
    select: (value) => (value !== '' ? '' : 'Выберите город из списка'),
  };

  const getError = (control) => {
    if (control.type === 'checkbox') {
      return control.checked ? '' : 'Необходимо согласие на обработку данных';
    }
    const value = control.value.trim();
    if (control.required && value === '') {
      return 'Заполните это поле';
    }
    const rule = rules[control.dataset.rule];
    return rule ? rule(value) : '';
  };

  const showError = (field, control, message) => {
    field.classList.add('is-invalid');
    control.setAttribute('aria-invalid', 'true');
    $('.field__error', field).textContent = message;
  };

  function clearError(field, control) {
    field.classList.remove('is-invalid');
    control.removeAttribute('aria-invalid');
    $('.field__error', field).textContent = '';
  }

  const validateControl = (control) => {
    const field = control.closest('.field');
    const message = getError(control);
    if (message) {
      showError(field, control, message);
    } else {
      clearError(field, control);
    }
    return message === '';
  };

  const validateForm = (form) => {
    const controls = $$('[data-rule]', form);
    const invalid = controls.filter((control) => !validateControl(control));
    if (invalid.length > 0) {
      invalid[0].focus();
    }
    return invalid.length === 0;
  };

  const resetForm = (form) => {
    form.reset();
    $$('[data-rule]', form).forEach((control) => clearError(control.closest('.field'), control));
  };

  // маска телефона: +7 700 000 00 00
  const formatPhone = (raw) => {
    let digits = raw.replace(/\D/g, '');
    if (digits === '') return '';
    if (digits[0] === '8') digits = `7${digits.slice(1)}`;
    else if (digits[0] !== '7') digits = `7${digits}`;
    digits = digits.slice(0, 11);
    const parts = [digits.slice(1, 4), digits.slice(4, 7), digits.slice(7, 9), digits.slice(9, 11)];
    return `+7${parts.filter(Boolean).map((part) => ` ${part}`).join('')}`;
  };

  $$('[data-rule="phone"]').forEach((input) => {
    input.addEventListener('input', () => {
      input.value = formatPhone(input.value);
    });
  });

  $$('form[novalidate]').forEach((form) => {
    form.addEventListener('focusout', (event) => {
      if (event.target.matches('[data-rule]') && !event.relatedTarget?.matches('[data-close-modal]')) {
        validateControl(event.target);
      }
    });
    form.addEventListener('input', (event) => {
      const control = event.target;
      if (control.matches('[data-rule]') && control.closest('.field').classList.contains('is-invalid')) {
        validateControl(control);
      }
    });
    form.addEventListener('change', (event) => {
      if (event.target.matches('select[data-rule], input[type="checkbox"][data-rule]')) {
        validateControl(event.target);
      }
    });
  });

  // Каждая форма — POST-запрос к своей функции базы данных
  const submitHandlers = {
    'contact-form': async (form) => {
      const lead = await API.rpc('create_lead', {
        p_name: form.elements.name.value.trim(),
        p_phone: form.elements.phone.value.trim(),
        p_email: form.elements.email.value.trim(),
        p_city: form.elements.city.value,
        p_message: form.elements.message.value.trim(),
        p_consent: form.elements.consent.checked,
      });
      resetForm(form);
      showMessage('Thank you', `Спасибо, ${lead.name}! Заявка №${lead.id} сохранена, дилер (${lead.dealer_city}) свяжется с вами в ближайшее время.`);
    },
    'subscribe-form': async (form) => {
      const subscriber = await API.rpc('subscribe', { p_email: form.elements.email.value.trim() });
      resetForm(form);
      showToast(`Готово! Новости Fender будут приходить на ${subscriber.email}.`, { type: 'success' });
    },
    'checkout-form': async (form) => {
      const order = await API.rpc('place_order', {
        p_name: form.elements.name.value.trim(),
        p_phone: form.elements.phone.value.trim(),
        p_address: form.elements.address.value.trim(),
        p_items: Object.entries(cart).map(([product, quantity]) => ({ product, quantity })),
      });
      cart = {};
      saveCart();
      resetForm(form);
      $('#cart-modal').close();
      showMessage('Order placed', `Спасибо за заказ №${order.id}, ${order.customer_name}! Сумма: ${formatPrice(order.total)}. Мы позвоним вам для подтверждения доставки.`);
      // остатки на складе изменились — обновляем каталог без перезагрузки страницы
      await loadProducts({ silent: true });
    },
  };

  // Поля, которые сервер может подсветить (hint из ошибки базы данных → name поля формы)
  const SERVER_FIELDS = { name: 'name', phone: 'phone', email: 'email', city: 'city', message: 'message', consent: 'consent', address: 'address' };

  $$('form[novalidate]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.getAttribute('aria-busy') === 'true' || !validateForm(form)) {
        return;
      }
      const button = $('[type="submit"]', form);
      button.disabled = true;
      button.classList.add('is-loading');
      form.setAttribute('aria-busy', 'true');
      try {
        await submitHandlers[form.id](form);
      } catch (error) {
        const control = error.field && SERVER_FIELDS[error.field] ? form.elements[SERVER_FIELDS[error.field]] : null;
        if (control && control.closest && control.closest('.field')) {
          showError(control.closest('.field'), control, error.message);
          control.focus();
        } else if (error.field === 'items') {
          // товар закончился, пока покупатель оформлял заказ: обновляем остатки и корзину
          showToast(error.message, { type: 'error' });
          await loadProducts({ silent: true });
        } else {
          showToast(error.message || 'Что-то пошло не так. Попробуйте ещё раз.', {
            type: 'error',
            action: error.network ? { label: 'Повторить', onClick: () => form.requestSubmit() } : null,
          });
        }
      } finally {
        form.removeAttribute('aria-busy');
        button.classList.remove('is-loading');
        button.disabled = form.id === 'checkout-form' ? cartSummary().count === 0 : false;
      }
    });
  });

  /* ---------- Битые картинки ---------- */
  $$('img').forEach((image) => {
    const markBroken = () => image.classList.add('is-broken');
    image.addEventListener('error', markBroken);
    if (image.complete && image.naturalWidth === 0) {
      markBroken();
    }
  });

  /* ---------- Запуск ---------- */
  if (API.configured) {
    loadProducts();
    loadDealers();
    startLive();
  } else {
    showToast('Демо-режим: база данных не подключена (js/config.js). Заказы не сохраняются.', { type: 'error', duration: 9000 });
  }
})();
