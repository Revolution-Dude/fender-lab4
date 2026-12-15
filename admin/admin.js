'use strict';

/**
 * Касса Fender · рабочее место кассира и администратора
 *  1. Общие помощники: запросы с токеном, уведомления, подтверждения
 *  2. Вход и выход
 *  3. Вкладки и сводка
 *  4. Продажа (чек, оплата, сдача)
 *  5. Заказы с сайта
 *  6. Товары: добавить / изменить гитару, остатки, скрыть с сайта
 *  7. Заявки, подписчики
 *  8. Сотрудники, смена пароля
 *  9. Реальное время и состояние сети
 */
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const API = window.FenderAPI;
  const money = (value) => API.formatPrice(value);
  const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const when = (iso) => dateFormat.format(new Date(iso));
  const digits = (value) => String(value || '').replace(/\D/g, '');
  const imageUrl = (src) => (src && src.startsWith('images/') ? `../${src}` : src || '../images/logo.png');

  /* ---------- 1. Помощники ---------- */
  const SESSION_KEY = 'fender-kassa-session';
  let session = null; // { token, staff, expires_at }

  const readSession = () => {
    for (const store of [sessionStorage, localStorage]) {
      try {
        const saved = JSON.parse(store.getItem(SESSION_KEY));
        if (saved && saved.token && new Date(saved.expires_at) > new Date()) {
          return saved;
        }
      } catch (error) { /* пусто */ }
    }
    return null;
  };

  const saveSession = (value, remember) => {
    const store = remember ? localStorage : sessionStorage;
    try {
      store.setItem(SESSION_KEY, JSON.stringify(value));
    } catch (error) { /* хранилище недоступно */ }
  };

  const clearSession = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    } catch (error) { /* пусто */ }
    session = null;
  };

  /** Вызов функции базы с токеном сотрудника. Истекла сессия → экран входа. */
  const call = async (name, args = {}) => {
    try {
      return await API.rpc(name, { p_token: session && session.token, ...args });
    } catch (error) {
      if (error.field === 'session') {
        logout(error.message);
      }
      throw error;
    }
  };

  const toasts = $('#toasts');
  const toast = (text, type = 'info', action = null) => {
    const item = document.createElement('div');
    item.className = `toast toast--${type}`;
    item.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const p = document.createElement('p');
    p.textContent = text;
    item.append(p);
    if (action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        item.remove();
        action.onClick();
      });
      item.append(button);
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast__close';
    close.setAttribute('aria-label', 'Закрыть');
    close.textContent = '×';
    close.addEventListener('click', () => item.remove());
    item.append(close);
    while (toasts.children.length >= 4) toasts.firstElementChild.remove();
    toasts.append(item);
    setTimeout(() => item.remove(), type === 'error' ? 8000 : 4000);
  };

  const showError = (error) => toast(error.message || 'Что-то пошло не так. Попробуйте ещё раз.', 'error');

  /** Красивое окно подтверждения вместо window.confirm */
  const confirmAction = (title, text, yesLabel = 'Да') => new Promise((resolve) => {
    const dialog = $('#confirm-modal');
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    $('#confirm-yes').textContent = yesLabel;
    const finish = (result) => {
      dialog.close();
      resolve(result);
    };
    $('#confirm-yes').onclick = () => finish(true);
    $('#confirm-no').onclick = () => finish(false);
    dialog.oncancel = () => resolve(false);
    dialog.showModal();
    $('#confirm-no').focus();
  });

  /** Кнопка-спиннер на время запроса */
  const busy = async (button, task) => {
    if (button) {
      button.disabled = true;
      button.classList.add('is-loading');
    }
    try {
      return await task();
    } finally {
      if (button) {
        button.disabled = false;
        button.classList.remove('is-loading');
      }
    }
  };

  const setLoader = (name, visible) => {
    const loader = $(`[data-loader="${name}"]`);
    if (loader) loader.hidden = !visible;
  };

  /** Ошибки полей: hint от сервера = name поля */
  const fieldError = (form, name, message) => {
    const control = form.elements[name];
    const holder = control && (control.closest ? control.closest('.field') : control[0] && control[0].closest('.field'));
    if (!holder) return false;
    holder.classList.add('is-invalid');
    const box = $('.field__error', holder);
    if (box) box.textContent = message;
    return true;
  };

  // ошибка поля исчезает, как только его начали исправлять
  document.addEventListener('input', (event) => {
    const field = event.target.closest && event.target.closest('.field.is-invalid');
    if (field) {
      field.classList.remove('is-invalid');
      const box = $('.field__error', field);
      if (box) box.textContent = '';
    }
  });

  const clearErrors = (form) => {
    $$('.field', form).forEach((field) => {
      field.classList.remove('is-invalid');
      const box = $('.field__error', field);
      if (box) box.textContent = '';
    });
  };

  const formatPhone = (raw) => {
    let d = digits(raw);
    if (d === '') return '';
    if (d[0] === '8') d = `7${d.slice(1)}`;
    else if (d[0] !== '7') d = `7${d}`;
    d = d.slice(0, 11);
    return `+7${[d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)].filter(Boolean).map((p) => ` ${p}`).join('')}`;
  };

  // поле с деньгами: 350000 → «350 000»
  const moneyInput = (input) => {
    input.addEventListener('input', () => {
      const d = digits(input.value).slice(0, 9).replace(/^0+(?=\d)/, '');
      input.value = d ? new Intl.NumberFormat('ru-RU').format(Number(d)) : '';
    });
  };

  $$('[data-toggle-password]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.togglePassword);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
    });
  });

  $$('[data-phone]').forEach((input) => input.addEventListener('input', () => {
    input.value = formatPhone(input.value);
  }));

  /* ---------- 2. Вход и выход ---------- */
  const loginScreen = $('#login-screen');
  const app = $('#app');
  const loginForm = $('#login-form');
  const loginError = $('#login-error');

  $('#login-password').addEventListener('keyup', (event) => {
    $('#caps-warning').hidden = !(event.getModifierState && event.getModifierState('CapsLock'));
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    loginError.hidden = true;
    const login = loginForm.elements.login.value.trim();
    const password = loginForm.elements.password.value;
    if (!login || !password) {
      loginError.textContent = 'Введите логин и пароль';
      loginError.hidden = false;
      return;
    }
    await busy($('#login-submit'), async () => {
      try {
        const result = await API.rpc('staff_login', { p_login: login, p_password: password });
        if (!result || !result.ok) {
          loginError.textContent = (result && result.message) || 'Не удалось войти';
          loginError.hidden = false;
          loginForm.elements.password.select();
          return;
        }
        session = { token: result.token, staff: result.staff, expires_at: result.expires_at };
        saveSession(session, $('#login-remember').checked);
        loginForm.reset();
        startApp();
      } catch (error) {
        loginError.textContent = error.message;
        loginError.hidden = false;
      }
    });
  });

  let stopLive = null;
  let pollTimer = null;

  function logout(message) {
    if (session) {
      API.rpc('staff_logout', { p_token: session.token }).catch(() => {});
    }
    clearSession();
    if (stopLive) stopLive();
    stopLive = null;
    clearInterval(pollTimer);
    app.hidden = true;
    loginScreen.hidden = false;
    if (message) {
      loginError.textContent = message;
      loginError.hidden = false;
    }
    $('#login-login').focus();
  }

  $('#logout').addEventListener('click', async () => {
    if (receiptCount() > 0 && !(await confirmAction('Выйти из кассы?', 'В чеке есть товары. Они не будут сохранены.', 'Выйти'))) {
      return;
    }
    logout();
  });

  /* ---------- 3. Вкладки и сводка ---------- */
  const loaders = {
    pos: () => loadProducts(),
    orders: () => loadOrders(),
    products: () => loadProducts(),
    leads: () => loadLeads(),
    subscribers: () => loadSubscribers(),
    staff: () => loadStaff(),
    account: () => {},
  };

  let currentTab = 'pos';
  const openTab = (name) => {
    currentTab = name;
    $$('.tab').forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-current', active ? 'page' : 'false');
    });
    $$('.panel').forEach((panel) => panel.classList.toggle('is-active', panel.id === `tab-${name}`));
    loaders[name]();
  };

  $$('.tab').forEach((tab) => tab.addEventListener('click', () => openTab(tab.dataset.tab)));
  $$('[data-go]').forEach((button) => button.addEventListener('click', () => {
    if (button.dataset.go === 'products') {
      $('#product-search').value = '';
    }
    openTab(button.dataset.go);
  }));
  $$('[data-reload]').forEach((button) => button.addEventListener('click', () => loaders[button.dataset.reload]()));

  const loadDashboard = async () => {
    try {
      const d = await call('staff_dashboard');
      $('#stat-revenue').textContent = money(d.today_revenue);
      $('#stat-orders').textContent = String(d.today_orders);
      $('#stat-new').textContent = String(d.new_orders);
      $('#stat-low').textContent = String(d.low_stock);
      const setCount = (id, n) => {
        $(id).textContent = String(n);
        $(id).hidden = !n;
      };
      setCount('#count-orders', d.new_orders);
      setCount('#count-leads', d.new_leads);
    } catch (error) {
      if (error.field !== 'session') console.warn(error.message);
    }
  };

  function startApp() {
    loginScreen.hidden = true;
    app.hidden = false;
    $('#user-name').textContent = session.staff.full_name;
    $('#user-role').textContent = session.staff.role === 'admin' ? 'администратор' : 'кассир';
    $$('[data-admin-only]').forEach((el) => {
      el.hidden = session.staff.role !== 'admin';
    });
    openTab('pos');
    loadDashboard();
    startLive();
  }

  /* ---------- 4. Продажа ---------- */
  let products = [];
  const receipt = new Map(); // slug → количество
  let posType = 'all';

  const receiptCount = () => Array.from(receipt.values()).reduce((a, b) => a + b, 0);
  const receiptTotal = () => Array.from(receipt.entries()).reduce((sum, [slug, qty]) => {
    const p = products.find((item) => item.slug === slug);
    return sum + (p ? p.price * qty : 0);
  }, 0);

  async function loadProducts() {
    setLoader('pos', products.length === 0);
    setLoader('products', products.length === 0);
    try {
      products = await call('staff_products');
      renderTiles();
      renderReceipt();
      renderProductList();
    } catch (error) {
      if (error.field !== 'session') {
        toast(error.message, 'error', { label: 'Повторить', onClick: loadProducts });
      }
    } finally {
      setLoader('pos', false);
      setLoader('products', false);
    }
  }

  const tilesRoot = $('#pos-tiles');

  function renderTiles() {
    const query = $('#pos-search').value.trim().toLowerCase();
    const list = products.filter((p) => p.is_active
      && (posType === 'all' || p.type === posType)
      && (!query || p.name.toLowerCase().includes(query)));

    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = query ? `Ничего не найдено по запросу «${query}»` : 'Нет товаров. Добавьте их во вкладке «Товары».';
      tilesRoot.replaceChildren(li);
      return;
    }

    tilesRoot.replaceChildren(...list.map((p) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      const inReceipt = receipt.get(p.slug) || 0;
      button.type = 'button';
      button.className = 'tile';
      button.dataset.slug = p.slug;
      button.disabled = p.stock <= 0;
      button.innerHTML = `
        <img class="tile__img" alt="" loading="lazy">
        <span class="tile__name"></span>
        <span class="tile__price"></span>
        <span class="tile__stock"></span>
        ${inReceipt ? `<span class="tile__qty" aria-label="в чеке">${inReceipt}</span>` : ''}`;
      $('.tile__img', button).src = imageUrl(p.image);
      $('.tile__name', button).textContent = p.name;
      $('.tile__price', button).textContent = money(p.price);
      const stock = $('.tile__stock', button);
      stock.textContent = p.stock <= 0 ? 'Нет на складе' : `На складе: ${p.stock} шт.`;
      stock.classList.toggle('is-low', p.stock > 0 && p.stock <= 2);
      li.append(button);
      return li;
    }));
  }

  $('#pos-search').addEventListener('input', renderTiles);
  $$('[data-pos-type]').forEach((button) => button.addEventListener('click', () => {
    posType = button.dataset.posType;
    $$('[data-pos-type]').forEach((b) => b.classList.toggle('is-active', b === button));
    renderTiles();
  }));

  tilesRoot.addEventListener('click', (event) => {
    const tile = event.target.closest('.tile');
    if (!tile || tile.disabled) return;
    const p = products.find((item) => item.slug === tile.dataset.slug);
    const qty = receipt.get(p.slug) || 0;
    if (qty >= Math.min(p.stock, 10)) {
      toast(`${p.name}: больше нет на складе`, 'error');
      return;
    }
    receipt.set(p.slug, qty + 1);
    renderReceipt();
    renderTiles();
  });

  const receiptList = $('#receipt-list');
  const sellForm = $('#sell-form');
  const cashGiven = $('#cash-given');
  moneyInput(cashGiven);

  function renderReceipt() {
    // убираем из чека товары, которых больше нет
    receipt.forEach((qty, slug) => {
      const p = products.find((item) => item.slug === slug);
      if (!p || !p.is_active || p.stock <= 0) receipt.delete(slug);
      else if (qty > p.stock) receipt.set(slug, p.stock);
    });

    receiptList.replaceChildren(...Array.from(receipt.entries()).map(([slug, qty]) => {
      const p = products.find((item) => item.slug === slug);
      const li = document.createElement('li');
      li.className = 'line';
      li.dataset.slug = slug;
      li.innerHTML = `
        <span class="line__name"></span><span class="line__sum"></span>
        <span class="line__controls">
          <button class="round" type="button" data-line="dec" aria-label="Меньше">−</button>
          <output>${qty}</output>
          <button class="round" type="button" data-line="inc" aria-label="Больше">+</button>
          <span>× ${money(p.price)}</span>
          <button class="link-btn" type="button" data-line="remove">Убрать</button>
        </span>`;
      $('.line__name', li).textContent = p.name;
      $('.line__sum', li).textContent = money(p.price * qty);
      $('[data-line="inc"]', li).disabled = qty >= Math.min(p.stock, 10);
      return li;
    }));

    const count = receiptCount();
    const total = receiptTotal();
    $('#receipt-empty').hidden = count > 0;
    $('#receipt-total').textContent = money(total);
    $('#sell-submit').disabled = count === 0;
    $('#receipt-clear').disabled = count === 0;
    $('#sell-submit').textContent = count ? `ПРОБИТЬ ${money(total)}` : 'ПРОБИТЬ ПРОДАЖУ';
    renderCash();
  }

  receiptList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-line]');
    if (!button) return;
    const slug = button.closest('.line').dataset.slug;
    const qty = receipt.get(slug);
    if (button.dataset.line === 'inc') receipt.set(slug, qty + 1);
    if (button.dataset.line === 'dec') {
      if (qty <= 1) receipt.delete(slug);
      else receipt.set(slug, qty - 1);
    }
    if (button.dataset.line === 'remove') receipt.delete(slug);
    renderReceipt();
    renderTiles();
  });

  $('#receipt-clear').addEventListener('click', async () => {
    if (await confirmAction('Очистить чек?', 'Все товары будут убраны из чека.', 'Очистить')) {
      receipt.clear();
      renderReceipt();
      renderTiles();
    }
  });

  // Наличные: подсказки купюр и расчёт сдачи
  function renderCash() {
    const isCash = sellForm.elements.payment.value === 'cash';
    $('#cash-box').hidden = !isCash;
    const total = receiptTotal();
    const quick = $('#cash-quick');
    quick.replaceChildren();
    if (total > 0) {
      const options = new Set([total]);
      [5000, 10000, 20000, 50000, 100000].forEach((step) => options.add(Math.ceil(total / step) * step));
      Array.from(options).sort((a, b) => a - b).slice(0, 5).forEach((value) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = value === total ? 'Без сдачи' : money(value);
        b.addEventListener('click', () => {
          cashGiven.value = new Intl.NumberFormat('ru-RU').format(value);
          renderCash();
        });
        quick.append(b);
      });
    }
    const given = Number(digits(cashGiven.value));
    const change = $('#cash-change');
    change.className = 'change';
    if (!isCash || !given || !total) {
      change.textContent = '';
    } else if (given < total) {
      change.textContent = `Не хватает ${money(total - given)}`;
      change.classList.add('is-bad');
    } else {
      change.textContent = `Сдача: ${money(given - total)}`;
      change.classList.add('is-ok');
    }
  }

  cashGiven.addEventListener('input', renderCash);
  $$('input[name="payment"]', sellForm).forEach((r) => r.addEventListener('change', renderCash));

  sellForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors(sellForm);
    const total = receiptTotal();
    const payment = sellForm.elements.payment.value;
    const given = Number(digits(cashGiven.value));
    if (payment === 'cash' && given && given < total) {
      toast(`Получено меньше суммы чека: не хватает ${money(total - given)}`, 'error');
      cashGiven.focus();
      return;
    }
    await busy($('#sell-submit'), async () => {
      try {
        const order = await call('staff_sell', {
          p_items: Array.from(receipt.entries()).map(([product, quantity]) => ({ product, quantity })),
          p_payment: payment,
          p_customer_name: sellForm.elements.customer_name.value.trim() || null,
          p_customer_phone: sellForm.elements.customer_phone.value.trim() || null,
        });
        showCheck(order, payment, given);
        receipt.clear();
        sellForm.reset();
        cashGiven.value = '';
        $('.customer', sellForm).open = false;
        await loadProducts();
        loadDashboard();
      } catch (error) {
        if (!(error.field && fieldError(sellForm, error.field, error.message))) {
          showError(error);
        } else {
          $('.customer', sellForm).open = true;
        }
        if (error.field === 'items') loadProducts();
      }
    });
    renderReceipt();
  });

  function showCheck(order, payment, given) {
    $('#check-title').textContent = `Продажа №${order.id}`;
    $('#check-lines').replaceChildren(...order.items.map((item) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      const sum = document.createElement('span');
      name.textContent = `${item.name} × ${item.quantity}`;
      sum.textContent = money(item.price * item.quantity);
      li.append(name, sum);
      return li;
    }));
    $('#check-total').textContent = money(order.total);
    $('#check-extra').textContent = payment === 'cash'
      ? `Наличные${given ? `: получено ${money(given)}, сдача ${money(Math.max(given - order.total, 0))}` : ''}. Кассир: ${session.staff.full_name}`
      : `Оплата картой. Кассир: ${session.staff.full_name}`;
    $('#check-modal').showModal();
  }

  $('#check-print-btn').addEventListener('click', () => window.print());
  $$('dialog [data-close]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));

  /* ---------- 5. Заказы ---------- */
  const STATUS = {
    new: 'Новый', confirmed: 'Подтверждён', shipped: 'Отправлен', done: 'Выполнен', cancelled: 'Отменён',
  };
  const NEXT = {
    new: ['confirmed', '✔ Подтвердить (позвонил клиенту)'],
    confirmed: ['shipped', '🚚 Отправлен'],
    shipped: ['done', '✔ Выполнен (клиент получил)'],
  };
  let orderFilter = 'active';
  let orders = [];
  let freshOrderId = null;

  async function loadOrders() {
    setLoader('orders', orders.length === 0);
    try {
      orders = await call('staff_orders', { p_limit: 200 });
      renderOrders();
    } catch (error) {
      if (error.field !== 'session') toast(error.message, 'error', { label: 'Повторить', onClick: loadOrders });
    } finally {
      setLoader('orders', false);
    }
  }

  function renderOrders() {
    const list = orders.filter((o) => {
      if (orderFilter === 'all') return true;
      if (orderFilter === 'active') return ['new', 'confirmed', 'shipped'].includes(o.status);
      return o.status === orderFilter;
    });
    const root = $('#orders-list');
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Здесь пока пусто.';
      root.replaceChildren(li);
      return;
    }
    root.replaceChildren(...list.map((o) => {
      const li = document.createElement('li');
      li.className = `order${o.id === freshOrderId ? ' is-fresh' : ''}`;
      li.innerHTML = `
        <div class="order__head">
          <span class="order__id">№${o.id}</span>
          <span class="badge badge--${o.status}">${STATUS[o.status]}</span>
          ${o.source === 'pos' ? '<span class="badge badge--pos">касса</span>' : '<span class="badge">сайт</span>'}
          <span class="order__time">${when(o.created_at)}</span>
        </div>
        <span class="order__total">${money(o.total)}</span>
        <div class="order__body">
          <div><b class="js-name"></b><br><a class="js-phone"></a><br><span class="js-address"></span></div>
          <ul class="order__items"></ul>
        </div>
        <div class="order__actions"></div>`;
      $('.js-name', li).textContent = o.customer_name || '—';
      const phone = $('.js-phone', li);
      phone.textContent = o.phone || 'телефон не указан';
      if (o.phone) phone.href = `tel:${o.phone.replace(/[^\d+]/g, '')}`;
      $('.js-address', li).textContent = o.source === 'pos'
        ? `${o.payment === 'cash' ? 'Наличные' : 'Карта'} · кассир: ${o.cashier || '—'}`
        : o.address || '';
      $('.order__items', li).replaceChildren(...o.items.map((item) => {
        const row = document.createElement('li');
        row.textContent = `${item.name} × ${item.quantity} — ${money(item.price * item.quantity)}`;
        return row;
      }));
      const actions = $('.order__actions', li);
      if (NEXT[o.status]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn--ok btn--sm';
        b.textContent = NEXT[o.status][1];
        b.addEventListener('click', () => setOrderStatus(o, NEXT[o.status][0], b));
        actions.append(b);
      }
      if (o.status !== 'cancelled' && o.status !== 'done') {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'btn btn--ghost btn--sm';
        c.textContent = 'Отменить заказ';
        c.addEventListener('click', async () => {
          if (await confirmAction(`Отменить заказ №${o.id}?`, 'Товары вернутся на склад. Отменённый заказ нельзя восстановить.', 'Отменить заказ')) {
            setOrderStatus(o, 'cancelled', c);
          }
        });
        actions.append(c);
      }
      return li;
    }));
  }

  async function setOrderStatus(order, status, button) {
    await busy(button, async () => {
      try {
        await call('staff_set_order_status', { p_id: order.id, p_status: status });
        order.status = status;
        renderOrders();
        toast(`Заказ №${order.id}: ${STATUS[status].toLowerCase()}`, 'success');
        loadDashboard();
        if (status === 'cancelled') loadProducts();
      } catch (error) {
        showError(error);
      }
    });
  }

  $$('#order-filter [data-status]').forEach((button) => button.addEventListener('click', () => {
    orderFilter = button.dataset.status;
    $$('#order-filter [data-status]').forEach((b) => b.classList.toggle('is-active', b === button));
    renderOrders();
  }));

  /* ---------- 6. Товары ---------- */
  const productsRoot = $('#products-list');

  function renderProductList() {
    const query = $('#product-search').value.trim().toLowerCase();
    const showHidden = $('#show-hidden').checked;
    const list = products.filter((p) => (showHidden || p.is_active) && (!query || p.name.toLowerCase().includes(query)));
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = query ? 'Ничего не найдено' : 'Каталог пуст. Нажмите «Добавить гитару».';
      productsRoot.replaceChildren(li);
      return;
    }
    productsRoot.replaceChildren(...list.map((p) => {
      const li = document.createElement('li');
      li.className = `prow${p.is_active ? '' : ' is-hidden'}`;
      li.dataset.id = p.id;
      const stockClass = p.stock <= 0 ? 'is-out' : p.stock <= 2 ? 'is-low' : '';
      li.innerHTML = `
        <img class="prow__img" alt="" loading="lazy">
        <div><p class="prow__name"></p><p class="prow__meta"></p></div>
        <p class="prow__price"></p>
        <div class="stepper" role="group" aria-label="Остаток на складе">
          <button type="button" data-stock="-1" aria-label="Минус один">−</button>
          <output class="${stockClass}" title="штук на складе">${p.stock}</output>
          <button type="button" data-stock="1" aria-label="Плюс один">+</button>
        </div>
        <div class="prow__actions">
          <button class="btn btn--sm" type="button" data-edit>✏️ Изменить</button>
          <button class="btn btn--ghost btn--sm" type="button" data-toggle>${p.is_active ? 'Скрыть с сайта' : 'Вернуть на сайт'}</button>
        </div>`;
      $('.prow__img', li).src = imageUrl(p.image);
      $('.prow__name', li).textContent = p.name;
      $('.prow__meta', li).textContent = `${p.type === 'bass' ? 'Бас-гитара' : 'Электрогитара'}${p.is_active ? '' : ' · скрыта с сайта'}`;
      $('.prow__price', li).textContent = money(p.price);
      return li;
    }));
  }

  $('#product-search').addEventListener('input', renderProductList);
  $('#show-hidden').addEventListener('change', renderProductList);

  productsRoot.addEventListener('click', async (event) => {
    const row = event.target.closest('.prow');
    if (!row) return;
    const p = products.find((item) => String(item.id) === row.dataset.id);
    const stockButton = event.target.closest('[data-stock]');
    if (stockButton) {
      try {
        const updated = await call('staff_change_stock', { p_id: p.id, p_delta: Number(stockButton.dataset.stock) });
        Object.assign(p, updated);
        renderProductList();
        renderTiles();
        loadDashboard();
      } catch (error) {
        showError(error);
      }
      return;
    }
    if (event.target.closest('[data-edit]')) {
      openProductForm(p);
      return;
    }
    const toggle = event.target.closest('[data-toggle]');
    if (toggle) {
      if (p.is_active && !(await confirmAction(`Скрыть «${p.name}» с сайта?`, 'Покупатели перестанут видеть эту гитару. Вернуть её можно в любой момент: отметьте «Показать скрытые».', 'Скрыть'))) {
        return;
      }
      await busy(toggle, async () => {
        try {
          const updated = await call('staff_set_product_active', { p_id: p.id, p_active: !p.is_active });
          Object.assign(p, updated);
          renderProductList();
          renderTiles();
          toast(updated.is_active ? `«${p.name}» снова на сайте` : `«${p.name}» скрыта с сайта`, 'success', updated.is_active ? null : {
            label: 'Отменить',
            onClick: async () => {
              Object.assign(p, await call('staff_set_product_active', { p_id: p.id, p_active: true }));
              renderProductList();
              renderTiles();
            },
          });
        } catch (error) {
          showError(error);
        }
      });
    }
  });

  // --- окно «Добавить / изменить гитару» ---
  const productModal = $('#product-modal');
  const productForm = $('#product-form');
  const BUILTIN_IMAGES = ['stratocaster', 'telecaster', 'jazzmaster', 'mustang', 'jazz-bass', 'precision-bass'].map((n) => `images/${n}.png`);
  let uploadedImage = null;

  moneyInput(productForm.elements.price);

  const renderGallery = () => {
    const selected = productForm.elements.image.value;
    const images = [...BUILTIN_IMAGES];
    if (uploadedImage) images.unshift(uploadedImage);
    if (selected && !images.includes(selected)) images.unshift(selected);
    $('#pf-gallery').replaceChildren(...images.map((src, index) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gallery__item';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(src === selected));
      b.setAttribute('aria-label', src.startsWith('data:') ? 'Загруженное фото' : `Фото ${index + 1}`);
      b.dataset.src = src;
      const img = document.createElement('img');
      img.src = imageUrl(src);
      img.alt = '';
      b.append(img);
      return b;
    }));
  };

  $('#pf-gallery').addEventListener('click', (event) => {
    const item = event.target.closest('.gallery__item');
    if (!item) return;
    productForm.elements.image.value = item.dataset.src;
    item.closest('.field').classList.remove('is-invalid');
    $('[data-error-for="image"]').textContent = '';
    renderGallery();
    updatePreview();
  });

  // своё фото: уменьшаем в браузере до 600px и сохраняем как WebP (≈30–60 КБ)
  $('#pf-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast('Подходят только фото PNG, JPG или WebP', 'error');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL('image/webp', 0.82);
      if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', 0.82);
      if (data.length > 400000) {
        toast('Фото слишком большое даже после сжатия. Выберите другое.', 'error');
        return;
      }
      uploadedImage = data;
      productForm.elements.image.value = data;
      renderGallery();
      updatePreview();
    } catch (error) {
      toast('Не удалось открыть это фото. Попробуйте другое.', 'error');
    }
  });

  const stockInput = productForm.elements.stock;
  $$('[data-step]', productForm).forEach((button) => button.addEventListener('click', () => {
    stockInput.value = String(Math.min(999, Math.max(0, (Number(digits(stockInput.value)) || 0) + Number(button.dataset.step))));
    updatePreview();
  }));
  stockInput.addEventListener('input', () => {
    stockInput.value = digits(stockInput.value).slice(0, 3);
  });

  function updatePreview() {
    const f = productForm.elements;
    $('#pv-name').textContent = f.name.value.trim() || 'Название';
    $('#pv-text').textContent = f.description.value.trim() || 'Описание';
    $('#pv-price').textContent = money(digits(f.price.value));
    const stock = Number(digits(f.stock.value)) || 0;
    $('#pv-stock').textContent = stock <= 0 ? 'Нет в наличии' : stock <= 2 ? `Осталось ${stock} шт. — успейте купить` : `В наличии: ${stock} шт.`;
    $('#pv-img').src = imageUrl(f.image.value);
    $('#pf-counter').textContent = `${f.description.value.length}/200`;
  }

  productForm.addEventListener('input', updatePreview);
  productForm.addEventListener('change', updatePreview);

  function openProductForm(product) {
    productForm.reset();
    clearErrors(productForm);
    uploadedImage = null;
    const f = productForm.elements;
    $('#product-modal-title').textContent = product ? `Изменить: ${product.name}` : 'Новая гитара';
    f.id.value = product ? product.id : '';
    f.name.value = product ? product.name : '';
    f.type.value = product ? product.type : 'guitar';
    f.price.value = product ? new Intl.NumberFormat('ru-RU').format(product.price) : '';
    f.stock.value = product ? product.stock : 1;
    f.description.value = product ? product.description : '';
    f.image.value = product ? product.image : '';
    renderGallery();
    updatePreview();
    productModal.showModal();
    f.name.focus();
  }

  $('#product-add').addEventListener('click', () => openProductForm(null));

  productForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors(productForm);
    const f = productForm.elements;

    // проверяем в браузере, чтобы сразу подсказать, что исправить
    const errors = {};
    if (f.name.value.trim().length < 2) errors.name = 'Введите название (минимум 2 символа)';
    const price = Number(digits(f.price.value));
    if (!price) errors.price = 'Укажите цену, например 350 000';
    else if (price < 1000) errors.price = 'Цена должна быть не меньше 1 000 ₸';
    if (f.stock.value === '') errors.stock = 'Укажите количество (можно 0)';
    if (!f.image.value) errors.image = 'Выберите фото из списка или загрузите своё';
    if (Object.keys(errors).length) {
      Object.entries(errors).forEach(([name, message]) => {
        if (!fieldError(productForm, name, message)) toast(message, 'error');
      });
      const first = f[Object.keys(errors)[0]];
      if (first && first.focus) first.focus();
      return;
    }

    await busy($('#pf-submit'), async () => {
      try {
        const saved = await call('staff_save_product', {
          p_product: {
            id: f.id.value || null,
            name: f.name.value.trim(),
            type: f.type.value,
            price: String(price),
            stock: String(Number(digits(f.stock.value)) || 0),
            description: f.description.value.trim(),
            image: f.image.value,
          },
        });
        productModal.close();
        toast(f.id.value ? `«${saved.name}» сохранена. Сайт обновится сам.` : `«${saved.name}» добавлена в каталог и уже видна на сайте`, 'success');
        await loadProducts();
      } catch (error) {
        if (!(error.field && fieldError(productForm, error.field, error.message))) showError(error);
      }
    });
  });

  /* ---------- 7. Заявки и подписчики ---------- */
  const LEAD_STATUS = { new: 'Новая', in_progress: 'В работе', closed: 'Закрыта' };

  async function loadLeads() {
    setLoader('leads', true);
    try {
      const leads = await call('staff_leads');
      const root = $('#leads-list');
      if (!leads.length) {
        root.innerHTML = '<li class="empty">Заявок пока нет.</li>';
        return;
      }
      root.replaceChildren(...leads.map((l) => {
        const li = document.createElement('li');
        li.className = 'order';
        li.innerHTML = `
          <div class="order__head"><span class="order__id">№${l.id}</span>
            <span class="badge badge--${l.status}">${LEAD_STATUS[l.status]}</span>
            <span class="order__time">${when(l.created_at)} · дилер: <span class="js-city"></span></span></div>
          <span></span>
          <div class="order__body"><div><b class="js-name"></b><br><a class="js-phone"></a><br><a class="js-email"></a></div></div>
          <p class="order__msg js-msg"></p>
          <div class="order__actions"></div>`;
        $('.js-city', li).textContent = l.dealer_city;
        $('.js-name', li).textContent = l.name;
        $('.js-phone', li).textContent = l.phone;
        $('.js-phone', li).href = `tel:${l.phone.replace(/[^\d+]/g, '')}`;
        $('.js-email', li).textContent = l.email;
        $('.js-email', li).href = `mailto:${l.email}`;
        $('.js-msg', li).textContent = l.message;
        const actions = $('.order__actions', li);
        [['in_progress', 'Взять в работу'], ['closed', '✔ Закрыть заявку'], ['new', 'Вернуть в новые']]
          .filter(([status]) => status !== l.status)
          .forEach(([status, label]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `btn btn--sm ${status === 'closed' ? 'btn--ok' : 'btn--ghost'}`;
            b.textContent = label;
            b.addEventListener('click', () => busy(b, async () => {
              try {
                await call('staff_set_lead_status', { p_id: l.id, p_status: status });
                loadLeads();
                loadDashboard();
              } catch (error) {
                showError(error);
              }
            }));
            actions.append(b);
          });
        return li;
      }));
    } catch (error) {
      if (error.field !== 'session') toast(error.message, 'error', { label: 'Повторить', onClick: loadLeads });
    } finally {
      setLoader('leads', false);
    }
  }

  let subscribers = [];
  async function loadSubscribers() {
    setLoader('subscribers', true);
    try {
      subscribers = await call('staff_subscribers');
      const root = $('#subscribers-list');
      if (!subscribers.length) {
        root.innerHTML = '<li class="empty">Подписчиков пока нет.</li>';
        return;
      }
      root.replaceChildren(...subscribers.map((s) => {
        const li = document.createElement('li');
        li.className = 'row';
        li.innerHTML = '<div class="row__main"><p class="js-email"></p><p class="row__sub"></p></div><button class="btn btn--ghost btn--sm" type="button">Удалить</button>';
        $('.js-email', li).textContent = s.email;
        $('.row__sub', li).textContent = `подписан ${when(s.created_at)}`;
        $('button', li).addEventListener('click', async () => {
          if (await confirmAction('Удалить подписчика?', `${s.email} больше не будет получать рассылку.`, 'Удалить')) {
            try {
              await call('staff_delete_subscriber', { p_id: s.id });
              toast('Подписчик удалён', 'success');
              loadSubscribers();
            } catch (error) {
              showError(error);
            }
          }
        });
        return li;
      }));
    } catch (error) {
      if (error.field !== 'session') toast(error.message, 'error');
    } finally {
      setLoader('subscribers', false);
    }
  }

  $('#copy-emails').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(subscribers.map((s) => s.email).join(', '));
      toast(`Скопировано адресов: ${subscribers.length}`, 'success');
    } catch (error) {
      toast('Не удалось скопировать. Выделите адреса вручную.', 'error');
    }
  });

  /* ---------- 8. Сотрудники и пароль ---------- */
  async function loadStaff() {
    setLoader('staff', true);
    try {
      const list = await call('staff_list');
      $('#staff-list').replaceChildren(...list.map((s) => {
        const li = document.createElement('li');
        li.className = 'row';
        li.innerHTML = `<div class="row__main"><p><b class="js-name"></b> · <span class="js-login"></span></p><p class="row__sub"></p></div>
          <span class="badge">${s.role === 'admin' ? 'администратор' : 'кассир'}</span>
          <button class="btn btn--ghost btn--sm" type="button" data-reset>Новый пароль</button>
          <button class="btn btn--ghost btn--sm" type="button" data-active>${s.is_active ? 'Отключить' : 'Включить'}</button>`;
        $('.js-name', li).textContent = s.full_name;
        $('.js-login', li).textContent = s.login;
        $('.row__sub', li).textContent = `${s.is_active ? 'активен' : 'отключён'} · последний вход: ${s.last_login_at ? when(s.last_login_at) : 'ещё не входил'}`;
        const isSelf = s.id === session.staff.id;
        $('[data-active]', li).disabled = isSelf;
        $('[data-active]', li).addEventListener('click', async () => {
          if (s.is_active && !(await confirmAction(`Отключить ${s.full_name}?`, 'Сотрудник сразу потеряет доступ к кассе.', 'Отключить'))) return;
          try {
            await call('staff_update', { p_id: s.id, p_role: s.role, p_active: !s.is_active });
            loadStaff();
          } catch (error) {
            showError(error);
          }
        });
        $('[data-reset]', li).addEventListener('click', async () => {
          const password = generatePassword();
          if (!(await confirmAction(`Новый пароль для ${s.login}`, `Новый пароль: ${password}\nЗапишите его и передайте сотруднику. Старый пароль перестанет работать.`, 'Сохранить пароль'))) return;
          try {
            await call('staff_update', { p_id: s.id, p_role: s.role, p_active: s.is_active, p_new_password: password });
            toast(`Пароль для ${s.login} изменён: ${password}`, 'success');
          } catch (error) {
            showError(error);
          }
        });
        return li;
      }));
    } catch (error) {
      if (error.field !== 'session') showError(error);
    } finally {
      setLoader('staff', false);
    }
  }

  const generatePassword = () => {
    const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
    const nums = '23456789';
    const random = new Uint32Array(10);
    crypto.getRandomValues(random);
    const chars = Array.from(random, (n, i) => (i % 4 === 3 ? nums : letters)[n % (i % 4 === 3 ? nums.length : letters.length)]);
    return chars.join('');
  };

  $('#staff-generate').addEventListener('click', () => {
    $('#staff-password').value = generatePassword();
  });

  $('#staff-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);
    await busy($('[type="submit"]', form), async () => {
      try {
        const created = await call('staff_create', {
          p_login: form.elements.login.value.trim(),
          p_full_name: form.elements.full_name.value.trim(),
          p_password: form.elements.password.value,
          p_role: form.elements.role.value,
        });
        toast(`Сотрудник ${created.login} создан. Пароль сохранён в виде bcrypt-хеша.`, 'success');
        form.reset();
        loadStaff();
      } catch (error) {
        if (!(error.field && fieldError(form, error.field, error.message))) showError(error);
      }
    });
  });

  $('#password-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);
    if (form.elements.new.value !== form.elements.repeat.value) {
      fieldError(form, 'repeat', 'Пароли не совпадают');
      return;
    }
    await busy($('[type="submit"]', form), async () => {
      try {
        await call('staff_change_password', { p_old: form.elements.old.value, p_new: form.elements.new.value });
        form.reset();
        toast('Пароль изменён. На других устройствах нужно будет войти заново.', 'success');
      } catch (error) {
        if (!(error.field && fieldError(form, error.field, error.message))) showError(error);
      }
    });
  });

  /* ---------- 9. Реальное время и сеть ---------- */
  const liveStatus = (state, text) => {
    const el = $('#live-status');
    el.classList.toggle('is-on', state === 'on');
    el.classList.toggle('is-off', state === 'off');
    $('#live-text').textContent = text;
  };

  let refreshTimer = null;
  const refreshSoon = () => {
    // несколько событий подряд → одно обновление
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      loadDashboard();
      if (currentTab === 'orders') loadOrders();
      if (currentTab === 'leads') loadLeads();
      if (currentTab === 'subscribers') loadSubscribers();
    }, 300);
  };

  function onLive(table, payload) {
    if (table === 'products') {
      const row = payload.new;
      if (row && row.id) {
        const index = products.findIndex((p) => p.id === row.id);
        if (index >= 0) products[index] = { ...products[index], ...row };
        else products.push(row);
        renderTiles();
        renderReceipt();
        renderProductList();
      }
      loadDashboard();
      return;
    }
    const a = payload.new;
    if (!a) return;
    if (a.kind === 'order' && a.action === 'insert') {
      freshOrderId = a.ref_id;
      toast(`Новый заказ №${a.ref_id}`, 'success', { label: 'Открыть', onClick: () => openTab('orders') });
      loadOrders();
    } else if (a.kind === 'lead' && a.action === 'insert') {
      toast(`Новая заявка дилеру №${a.ref_id}`, 'success', { label: 'Открыть', onClick: () => openTab('leads') });
    }
    refreshSoon();
  }

  function startLive() {
    if (stopLive) return;
    stopLive = API.live(['activity', 'products'], onLive, (status) => {
      if (status === 'SUBSCRIBED') liveStatus('on', 'Онлайн: обновляется само');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        liveStatus('off', 'Обновление раз в 20 сек.');
        startPolling();
      }
    });
    if (!stopLive) {
      liveStatus('off', 'Обновление раз в 20 сек.');
      startPolling();
    }
  }

  function startPolling() {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!session || document.visibilityState !== 'visible' || !navigator.onLine) return;
      loadDashboard();
      if (currentTab === 'orders') loadOrders();
      if (currentTab === 'pos' || currentTab === 'products') loadProducts();
    }, 20000);
  }

  const updateNetwork = () => {
    $('#net-banner').hidden = navigator.onLine;
  };
  window.addEventListener('offline', () => {
    updateNetwork();
    toast('Пропал интернет. Чек сохранится на экране, пробейте продажу после восстановления связи.', 'error');
  });
  window.addEventListener('online', () => {
    updateNetwork();
    toast('Связь восстановлена', 'success');
    if (session) {
      loadDashboard();
      loaders[currentTab]();
    }
  });
  updateNetwork();

  // предупреждение, если закрывают вкладку с непробитым чеком
  window.addEventListener('beforeunload', (event) => {
    if (receiptCount() > 0) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  /* ---------- Запуск ---------- */
  if (!API.configured) {
    loginError.textContent = 'База данных не подключена: заполните файл js/config.js (см. README).';
    loginError.hidden = false;
  }
  session = readSession();
  if (session) {
    startApp();
    // проверяем, что сессия ещё действительна
    call('staff_me').catch(() => {});
  } else {
    loginScreen.hidden = false;
  }
})();
