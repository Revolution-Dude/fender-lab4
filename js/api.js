'use strict';

/**
 * Fender · лабораторная работа №4
 * Клиент REST API (Supabase PostgREST) на Fetch API + async/await.
 *
 *   FenderAPI.get('/products?…')        — GET-запрос к таблице
 *   FenderAPI.rpc('place_order', {...}) — POST-запрос к функции базы данных
 *   FenderAPI.live(['products'], cb)    — подписка на изменения в реальном времени
 *
 * Любая ошибка (нет сети, сервер не ответил, неверные данные) превращается
 * в ApiError с понятным человеку текстом: интерфейс показывает его в уведомлении.
 */
(() => {
  const config = window.FENDER_CONFIG || {};
  const BASE = String(config.SUPABASE_URL || '').replace(/\/+$/, '');
  const KEY = String(config.SUPABASE_KEY || '').trim();
  const configured = /^(https:\/\/[^/]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(BASE) && !/ВАШ-ПРОЕКТ/.test(BASE) && KEY.length > 20 && !/ВСТАВЬТЕ/.test(KEY);
  const TIMEOUT_MS = 12000;

  class ApiError extends Error {
    constructor(message, { status = 0, field = null, code = null, network = false } = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.field = field;   // имя поля формы, к которому относится ошибка (приходит в hint)
      this.code = code;
      this.network = network;
    }
  }

  const headers = () => {
    const result = { apikey: KEY, 'Content-Type': 'application/json', Accept: 'application/json' };
    // старый формат ключа (JWT) передаётся ещё и в Authorization
    if (KEY.startsWith('eyJ')) {
      result.Authorization = `Bearer ${KEY}`;
    }
    return result;
  };

  // Сообщения базы (P0001 — наши проверки, 23505 — дубликат, 28000/42501 — доступ) уже написаны для людей
  const humanMessage = (status, data) => {
    if (data && ['P0001', '23505', '28000', '42501'].includes(data.code) && data.message) {
      return data.message;
    }
    if (status === 401 || status === 403) {
      return 'Сервер отклонил запрос: проверьте ключ в js/config.js.';
    }
    if (status === 404) {
      return 'Метод API не найден. Выполните файл supabase/schema.sql в Supabase.';
    }
    if (status === 429) {
      return 'Слишком много запросов. Подождите минуту и попробуйте снова.';
    }
    if (status >= 500) {
      return 'Сервер временно недоступен. Попробуйте ещё раз через минуту.';
    }
    return (data && data.message) || `Ошибка сервера (${status})`;
  };

  async function request(path, { method = 'GET', body, timeout = TIMEOUT_MS } = {}) {
    if (!configured) {
      throw new ApiError('База данных ещё не подключена: заполните файл js/config.js.', { code: 'not_configured', network: true });
    }
    if (!navigator.onLine) {
      throw new ApiError('Нет подключения к интернету. Проверьте сеть и попробуйте ещё раз.', { network: true });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response;
    try {
      response = await fetch(`${BASE}/rest/v1${path}`, {
        method,
        headers: headers(),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        cache: 'no-store',
      });
    } catch (error) {
      throw new ApiError(
        error.name === 'AbortError'
          ? 'Сервер слишком долго не отвечает. Проверьте интернет и попробуйте ещё раз.'
          : 'Не удалось связаться с сервером. Проверьте интернет и попробуйте ещё раз.',
        { network: true },
      );
    } finally {
      clearTimeout(timer);
    }

    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (error) {
      data = null;
    }

    if (!response.ok) {
      throw new ApiError(humanMessage(response.status, data), {
        status: response.status,
        field: data && data.hint ? data.hint : null,
        code: data && data.code ? data.code : null,
      });
    }
    return data;
  }

  const get = (path) => request(path);
  const rpc = (name, args = {}) => request(`/rpc/${name}`, { method: 'POST', body: args });

  /**
   * Realtime: подписка на изменения таблиц (Supabase Realtime, WebSocket).
   * Возвращает функцию отписки или null, если Realtime недоступен —
   * тогда страница сама обновляет данные по таймеру.
   */
  let client = null;
  function live(tables, onChange, onStatus) {
    if (!configured || !window.supabase || typeof window.supabase.createClient !== 'function') {
      return null;
    }
    try {
      client = client || window.supabase.createClient(BASE, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const channel = client.channel(`fender-live-${tables.join('-')}-${Math.random().toString(36).slice(2, 7)}`);
      tables.forEach((table) => {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => onChange(table, payload));
      });
      channel.subscribe((status) => onStatus && onStatus(status));
      return () => client.removeChannel(channel);
    } catch (error) {
      console.warn('Realtime недоступен:', error);
      return null;
    }
  }

  const numberFormat = new Intl.NumberFormat('ru-RU');
  const formatPrice = (value) => `${numberFormat.format(Number(value) || 0)} ₸`;

  window.FenderAPI = { configured, get, rpc, live, ApiError, formatPrice, baseUrl: BASE };
})();
