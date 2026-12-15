-- ==========================================================================
-- Fender · лабораторная работа №4 · база данных Supabase (PostgreSQL)
--
-- Как применить: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Скрипт можно запускать повторно: он ничего не дублирует.
--
-- Что внутри:
--   1. Расширения и ключ шифрования (Supabase Vault)
--   2. Таблицы магазина (public) и служебные таблицы (private)
--   3. Шифрование персональных данных (pgcrypto, AES-256)
--   4. Сотрудники: пароли в виде bcrypt-хеша, сессии, защита от подбора
--   5. REST-методы для сайта (anon): заказ, заявка, подписка
--   6. REST-методы для кассы (по токену сотрудника)
--   7. Права доступа (RLS) и обновления в реальном времени (Realtime)
--   8. Начальные данные
--
-- Схема public видна через REST API (https://<project>.supabase.co/rest/v1/…).
-- Схема private через API НЕ видна: там лежат сотрудники, хеши паролей и сессии.
-- ==========================================================================

-- ---------- 1. Расширения и ключ шифрования ----------
create extension if not exists pgcrypto with schema extensions;
create extension if not exists supabase_vault;

create schema if not exists private;
revoke all on schema private from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema private from anon, authenticated';
  end if;
end $$;

-- Ключ шифрования персональных данных создаётся один раз, случайный, 256 бит.
-- Хранится в Supabase Vault (зашифрован на диске), в коде сайта его нет.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'fender_pii_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'fender_pii_key',
      'Ключ AES-256 для шифрования имён, телефонов, адресов и email покупателей'
    );
  end if;
end $$;

-- ---------- 2. Таблицы ----------

-- Товары (каталог). Читать может любой посетитель сайта.
create table if not exists public.products (
  id          bigint generated always as identity primary key,
  slug        text    not null unique,
  name        text    not null check (char_length(name) between 2 and 60),
  type        text    not null check (type in ('guitar', 'bass')),
  description text    not null default '' check (char_length(description) <= 200),
  price       integer not null check (price between 0 and 50000000),
  stock       integer not null default 5 check (stock between 0 and 999),
  image       text    not null default '',
  is_active   boolean not null default true,
  sort        integer not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Дилеры
create table if not exists public.dealers (
  id        bigint generated always as identity primary key,
  city_slug text not null unique,
  city      text not null,
  address   text not null,
  phone     text not null,
  hours     text not null default ''
);

-- Сотрудники магазина (касса). Пароль хранится ТОЛЬКО как bcrypt-хеш.
create table if not exists private.staff (
  id              bigint generated always as identity primary key,
  login           text    not null unique check (login ~ '^[a-z0-9._-]{3,32}$'),
  full_name       text    not null check (char_length(full_name) between 2 and 80),
  role            text    not null default 'cashier' check (role in ('admin', 'cashier')),
  password_hash   text    not null,                    -- $2a$10$… (bcrypt, 10 раундов)
  is_active       boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until    timestamptz,
  created_at      timestamptz not null default now(),
  last_login_at   timestamptz
);

-- Сессии сотрудников: в базе лежит только SHA-256 от токена, сам токен знает только браузер.
create table if not exists private.staff_sessions (
  token_hash text primary key,
  staff_id   bigint not null references private.staff (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Заказы с сайта и продажи на кассе. Имя, телефон и адрес зашифрованы (bytea).
create table if not exists public.orders (
  id            bigint generated always as identity primary key,
  source        text    not null default 'site' check (source in ('site', 'pos')),
  status        text    not null default 'new' check (status in ('new', 'confirmed', 'shipped', 'done', 'cancelled')),
  payment       text    not null default 'online' check (payment in ('online', 'cash', 'card')),
  customer_name bytea,
  phone         bytea,
  address       bytea,
  total         integer not null check (total >= 0),
  cashier_id    bigint references private.staff (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.order_items (
  id           bigint generated always as identity primary key,
  order_id     bigint  not null references public.orders (id) on delete cascade,
  product_id   bigint  references public.products (id) on delete set null,
  product_name text    not null,
  price        integer not null check (price >= 0),
  quantity     integer not null check (quantity between 1 and 50)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- Заявки дилерам (форма «Contact a dealer»). Все личные поля зашифрованы.
create table if not exists public.leads (
  id         bigint generated always as identity primary key,
  dealer_id  bigint not null references public.dealers (id) on delete cascade,
  name       bytea  not null,
  phone      bytea  not null,
  email      bytea  not null,
  message    bytea  not null,
  status     text   not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

-- Подписчики. Email зашифрован; для проверки «уже подписан» хранится HMAC-SHA256 от email.
create table if not exists public.subscribers (
  id         bigint generated always as identity primary key,
  email      bytea  not null,
  email_hmac text   not null unique,
  created_at timestamptz not null default now()
);

-- Лента событий для кассы в реальном времени: только номер и тип, без личных данных.
create table if not exists public.activity (
  id         bigint generated always as identity primary key,
  kind       text   not null,           -- order / lead / subscriber
  action     text   not null,           -- created / updated
  ref_id     bigint not null,
  created_at timestamptz not null default now()
);

-- ---------- 3. Шифрование персональных данных ----------
create or replace function private.pii_key() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'fender_pii_key' limit 1
$$;

-- AES-256 (OpenPGP symmetric encryption из pgcrypto)
create or replace function private.encrypt(value text) returns bytea
language sql volatile security definer set search_path = '' as $$
  select case when value is null then null
    else extensions.pgp_sym_encrypt(value, private.pii_key(), 'cipher-algo=aes256') end
$$;

create or replace function private.decrypt(value bytea) returns text
language sql stable security definer set search_path = '' as $$
  select case when value is null then null
    else extensions.pgp_sym_decrypt(value, private.pii_key()) end
$$;

create or replace function private.email_hmac(email text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(lower(trim(email)), private.pii_key(), 'sha256'), 'hex')
$$;

-- ---------- Проверка данных (те же правила, что и в браузере) ----------
-- Ошибка поля: текст для человека + имя поля в hint, чтобы сайт подсветил нужное поле.
create or replace function private.fail(field text, message text) returns void
language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = message, hint = field;
end $$;

create or replace function private.clean_name(value text, field text default 'name') returns text
language plpgsql as $$
declare v text := btrim(regexp_replace(coalesce(value, ''), '\s+', ' ', 'g'));
begin
  if char_length(v) < 2 then perform private.fail(field, 'Введите имя (минимум 2 символа)'); end if;
  if char_length(v) > 80 then perform private.fail(field, 'Имя слишком длинное'); end if;
  if v !~ '^[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі '' ’-]+$' then
    perform private.fail(field, 'Имя может содержать только буквы');
  end if;
  return v;
end $$;

create or replace function private.clean_phone(value text, field text default 'phone') returns text
language plpgsql as $$
declare d text := regexp_replace(coalesce(value, ''), '\D', '', 'g');
begin
  if d !~ '^[78][0-9]{10}$' then
    perform private.fail(field, 'Введите телефон в формате +7 700 000 00 00');
  end if;
  return format('+7 %s %s %s %s', substr(d, 2, 3), substr(d, 5, 3), substr(d, 8, 2), substr(d, 10, 2));
end $$;

create or replace function private.clean_email(value text, field text default 'email') returns text
language plpgsql as $$
declare v text := lower(btrim(coalesce(value, '')));
begin
  if v !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or char_length(v) > 120 then
    perform private.fail(field, 'Введите корректный email, например name@example.com');
  end if;
  return v;
end $$;

create or replace function private.clean_text(value text, field text, min_len int, max_len int, message text) returns text
language plpgsql as $$
declare v text := btrim(coalesce(value, ''));
begin
  if char_length(v) < min_len or char_length(v) > max_len then perform private.fail(field, message); end if;
  return v;
end $$;

-- ---------- 4. Сотрудники: пароли, сессии ----------
create or replace function private.check_password_rules(pwd text, field text default 'password') returns void
language plpgsql as $$
begin
  if pwd is null or char_length(pwd) < 8 then
    perform private.fail(field, 'Пароль: минимум 8 символов');
  end if;
  if pwd !~ '[0-9]' or pwd !~ '[^0-9]' then
    perform private.fail(field, 'Пароль должен содержать и буквы, и цифры');
  end if;
end $$;

-- bcrypt: gen_salt('bf', 10) — соль + 2^10 раундов. Расшифровать хеш нельзя, только сравнить.
create or replace function private.hash_password(pwd text) returns text
language sql volatile set search_path = '' as $$
  select extensions.crypt(pwd, extensions.gen_salt('bf', 10))
$$;

-- Найти сотрудника по токену сессии. Нет сессии → ошибка 403, касса покажет экран входа.
create or replace function private.staff_by_token(p_token text, p_need_admin boolean default false)
returns private.staff
language plpgsql security definer set search_path = '' as $$
declare s private.staff;
begin
  select st.* into s
  from private.staff_sessions ss
  join private.staff st on st.id = ss.staff_id
  where ss.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
    and ss.expires_at > now()
    and st.is_active;
  if s.id is null then
    raise exception using errcode = '28000', message = 'Сессия истекла. Войдите снова.', hint = 'session';
  end if;
  if p_need_admin and s.role <> 'admin' then
    raise exception using errcode = '42501', message = 'Это может сделать только администратор.', hint = 'role';
  end if;
  return s;
end $$;

-- Первый администратор. Вызывается ОДИН раз вручную в SQL Editor (через API недоступен).
create or replace function public.setup_admin(p_login text, p_full_name text, p_password text)
returns text
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.staff) then
    raise exception 'Администратор уже создан. Новых сотрудников добавляйте в кассе, вкладка «Сотрудники».';
  end if;
  perform private.check_password_rules(p_password);
  insert into private.staff (login, full_name, role, password_hash)
  values (lower(btrim(p_login)), btrim(p_full_name), 'admin', private.hash_password(p_password));
  return 'Готово: администратор ' || lower(btrim(p_login)) || ' создан. Пароль сохранён как bcrypt-хеш.';
end $$;

-- Вход в кассу. Ошибку не «бросаем», а возвращаем, чтобы счётчик неудачных попыток сохранился.
create or replace function public.staff_login(p_login text, p_password text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s private.staff;
  v_token text;
  v_expires timestamptz := now() + interval '12 hours';
begin
  select * into s from private.staff where login = lower(btrim(coalesce(p_login, '')));

  if s.id is not null and s.locked_until is not null and s.locked_until > now() then
    return jsonb_build_object('ok', false, 'message',
      format('Слишком много неудачных попыток. Попробуйте через %s мин.', ceil(extract(epoch from s.locked_until - now()) / 60)));
  end if;

  if s.id is null or not s.is_active or s.password_hash <> extensions.crypt(coalesce(p_password, ''), s.password_hash) then
    if s.id is not null then
      update private.staff
      set failed_attempts = failed_attempts + 1,
          locked_until = case when failed_attempts + 1 >= 5 then now() + interval '5 minutes' end
      where id = s.id;
    end if;
    perform pg_sleep(0.4); -- замедляем перебор паролей
    return jsonb_build_object('ok', false, 'message', 'Неверный логин или пароль');
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.staff_sessions (token_hash, staff_id, expires_at)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), s.id, v_expires);
  update private.staff set failed_attempts = 0, locked_until = null, last_login_at = now() where id = s.id;
  delete from private.staff_sessions where expires_at < now();

  return jsonb_build_object('ok', true, 'token', v_token, 'expires_at', v_expires,
    'staff', jsonb_build_object('id', s.id, 'login', s.login, 'full_name', s.full_name, 'role', s.role));
end $$;

create or replace function public.staff_logout(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from private.staff_sessions where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

create or replace function public.staff_me(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  return jsonb_build_object('id', s.id, 'login', s.login, 'full_name', s.full_name, 'role', s.role);
end $$;

create or replace function public.staff_change_password(p_token text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  if s.password_hash <> extensions.crypt(coalesce(p_old, ''), s.password_hash) then
    perform private.fail('old', 'Текущий пароль введён неверно');
  end if;
  perform private.check_password_rules(p_new, 'new');
  update private.staff set password_hash = private.hash_password(p_new) where id = s.id;
  -- выходим на всех остальных устройствах
  delete from private.staff_sessions
  where staff_id = s.id and token_hash <> encode(extensions.digest(p_token, 'sha256'), 'hex');
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Общая логика заказа ----------
-- Цены и наличие берутся ТОЛЬКО из базы: подменить сумму из браузера нельзя.
create or replace function private.create_order(
  p_source text, p_items jsonb, p_name text, p_phone text, p_address text,
  p_payment text, p_status text, p_cashier bigint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order_id bigint;
  v_total integer := 0;
  v_item jsonb;
  v_qty integer;
  p public.products;
  v_lines jsonb := '[]'::jsonb;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    perform private.fail('items', 'Корзина пуста');
  end if;
  if jsonb_array_length(p_items) > 20 then
    perform private.fail('items', 'Слишком много позиций в одном заказе');
  end if;

  insert into public.orders (source, status, payment, customer_name, phone, address, total, cashier_id)
  values (p_source, p_status, p_payment, private.encrypt(p_name), private.encrypt(p_phone), private.encrypt(p_address), 0, p_cashier)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := case when (v_item ->> 'quantity') ~ '^[0-9]{1,3}$' then (v_item ->> 'quantity')::int else 0 end;
    if v_qty < 1 or v_qty > 10 then
      perform private.fail('items', 'Количество одного товара: от 1 до 10');
    end if;

    select * into p from public.products
    where slug = v_item ->> 'product' and is_active
    for update;

    if p.id is null then
      perform private.fail('items', 'Товар больше не продаётся. Обновите страницу.');
    end if;
    if p.stock < v_qty then
      perform private.fail('items', case when p.stock = 0
        then format('«%s» закончился', p.name)
        else format('«%s»: осталось только %s шт.', p.name, p.stock) end);
    end if;

    update public.products set stock = stock - v_qty, updated_at = now() where id = p.id;
    insert into public.order_items (order_id, product_id, product_name, price, quantity)
    values (v_order_id, p.id, p.name, p.price, v_qty);
    v_total := v_total + p.price * v_qty;
    v_lines := v_lines || jsonb_build_object('product', p.slug, 'name', p.name, 'price', p.price, 'quantity', v_qty);
  end loop;

  update public.orders set total = v_total where id = v_order_id;
  return jsonb_build_object('id', v_order_id, 'total', v_total, 'items', v_lines, 'customer_name', p_name);
end $$;

-- ---------- 5. REST-методы для сайта (вызываются без входа) ----------

-- POST /rest/v1/rpc/place_order — оформить заказ из корзины
create or replace function public.place_order(p_name text, p_phone text, p_address text, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return private.create_order(
    'site', p_items,
    private.clean_name(p_name),
    private.clean_phone(p_phone),
    private.clean_text(p_address, 'address', 6, 200, 'Укажите адрес: город, улица, дом'),
    'online', 'new', null);
end $$;

-- POST /rest/v1/rpc/create_lead — заявка дилеру
create or replace function public.create_lead(p_name text, p_phone text, p_email text, p_city text, p_message text, p_consent boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.dealers;
  v_name text := private.clean_name(p_name);
  v_phone text := private.clean_phone(p_phone);
  v_email text := private.clean_email(p_email);
  v_message text := private.clean_text(p_message, 'message', 10, 2000, 'Напишите минимум 10 символов');
  v_id bigint;
begin
  select * into d from public.dealers where city_slug = p_city;
  if d.id is null then perform private.fail('city', 'Выберите город из списка'); end if;
  if coalesce(p_consent, false) is false then perform private.fail('consent', 'Необходимо согласие на обработку данных'); end if;

  insert into public.leads (dealer_id, name, phone, email, message)
  values (d.id, private.encrypt(v_name), private.encrypt(v_phone), private.encrypt(v_email), private.encrypt(v_message))
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'name', v_name, 'dealer_city', d.city);
end $$;

-- POST /rest/v1/rpc/subscribe — подписка на новости
create or replace function public.subscribe(p_email text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := private.clean_email(p_email);
  v_id bigint;
begin
  if exists (select 1 from public.subscribers where email_hmac = private.email_hmac(v_email)) then
    raise exception using errcode = '23505', message = 'Этот email уже подписан на новости', hint = 'email';
  end if;
  insert into public.subscribers (email, email_hmac) values (private.encrypt(v_email), private.email_hmac(v_email))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'email', v_email);
end $$;

-- ---------- 6. REST-методы для кассы (нужен токен сотрудника) ----------

-- Сводка для главного экрана кассы
create or replace function public.staff_dashboard(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s private.staff := private.staff_by_token(p_token);
  v_day timestamptz := date_trunc('day', now() at time zone 'Asia/Almaty') at time zone 'Asia/Almaty';
begin
  return jsonb_build_object(
    'today_revenue', (select coalesce(sum(total), 0) from public.orders where status <> 'cancelled' and created_at >= v_day),
    'today_orders',  (select count(*) from public.orders where status <> 'cancelled' and created_at >= v_day),
    'new_orders',    (select count(*) from public.orders where status = 'new'),
    'new_leads',     (select count(*) from public.leads where status = 'new'),
    'low_stock',     (select count(*) from public.products where is_active and stock <= 2)
  );
end $$;

-- Продажа на кассе (покупатель в магазине)
create or replace function public.staff_sell(p_token text, p_items jsonb, p_payment text, p_customer_name text default null, p_customer_phone text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s private.staff := private.staff_by_token(p_token);
  v_name text := nullif(btrim(coalesce(p_customer_name, '')), '');
  v_phone text := nullif(btrim(coalesce(p_customer_phone, '')), '');
begin
  if p_payment not in ('cash', 'card') then perform private.fail('payment', 'Выберите способ оплаты'); end if;
  if v_name is not null then v_name := private.clean_name(v_name, 'customer_name'); end if;
  if v_phone is not null then v_phone := private.clean_phone(v_phone, 'customer_phone'); end if;
  return private.create_order('pos', p_items, coalesce(v_name, 'Покупатель в магазине'), v_phone, 'Самовывоз из магазина', p_payment, 'done', s.id);
end $$;

-- Список заказов (личные данные расшифровываются только здесь, для сотрудника)
create or replace function public.staff_orders(p_token text, p_status text default null, p_limit int default 100)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  return coalesce((
    select jsonb_agg(row_to_json(t) order by t.id desc)
    from (
      select o.id, o.source, o.status, o.payment, o.total, o.created_at,
             private.decrypt(o.customer_name) as customer_name,
             private.decrypt(o.phone) as phone,
             private.decrypt(o.address) as address,
             st.full_name as cashier,
             (select coalesce(jsonb_agg(jsonb_build_object('name', i.product_name, 'price', i.price, 'quantity', i.quantity) order by i.id), '[]')
              from public.order_items i where i.order_id = o.id) as items
      from public.orders o
      left join private.staff st on st.id = o.cashier_id
      where p_status is null or o.status = p_status
      order by o.id desc
      limit least(greatest(coalesce(p_limit, 100), 1), 500)
    ) t), '[]'::jsonb);
end $$;

create or replace function public.staff_set_order_status(p_token text, p_id bigint, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s private.staff := private.staff_by_token(p_token);
  o public.orders;
begin
  select * into o from public.orders where id = p_id for update;
  if o.id is null then perform private.fail('id', 'Заказ не найден'); end if;
  if p_status not in ('new', 'confirmed', 'shipped', 'done', 'cancelled') then perform private.fail('status', 'Неизвестный статус'); end if;
  if o.status = 'cancelled' then perform private.fail('status', 'Отменённый заказ нельзя изменить. Оформите новый.'); end if;

  -- отмена возвращает товар на склад
  if p_status = 'cancelled' then
    update public.products p set stock = least(p.stock + i.quantity, 999), updated_at = now()
    from public.order_items i where i.order_id = o.id and i.product_id = p.id;
  end if;

  update public.orders set status = p_status, updated_at = now() where id = o.id;
  return jsonb_build_object('id', o.id, 'status', p_status);
end $$;

-- Все товары, включая скрытые с сайта
create or replace function public.staff_products(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  return coalesce((select jsonb_agg(row_to_json(p) order by p.is_active desc, p.sort, p.id) from public.products p), '[]'::jsonb);
end $$;

-- Добавить новую гитару (без id) или изменить существующую (с id)
create or replace function public.staff_save_product(p_token text, p_product jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s private.staff := private.staff_by_token(p_token);
  v_id bigint := nullif(p_product ->> 'id', '')::bigint;
  v_name text := btrim(regexp_replace(coalesce(p_product ->> 'name', ''), '\s+', ' ', 'g'));
  v_type text := p_product ->> 'type';
  v_desc text := btrim(coalesce(p_product ->> 'description', ''));
  v_image text := btrim(coalesce(p_product ->> 'image', ''));
  v_price integer;
  v_stock integer;
  v_slug text;
  r public.products;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 60 then perform private.fail('name', 'Название: от 2 до 60 символов'); end if;
  if v_type is null or v_type not in ('guitar', 'bass') then perform private.fail('type', 'Выберите тип: электрогитара или бас-гитара'); end if;
  if coalesce(p_product ->> 'price', '') !~ '^[0-9]{1,8}$' then perform private.fail('price', 'Цена — целое число в тенге, например 350000'); end if;
  v_price := (p_product ->> 'price')::int;
  if v_price < 1000 or v_price > 50000000 then perform private.fail('price', 'Цена должна быть от 1 000 до 50 000 000 ₸'); end if;
  if coalesce(p_product ->> 'stock', '') !~ '^[0-9]{1,3}$' then perform private.fail('stock', 'Количество на складе — число от 0 до 999'); end if;
  v_stock := (p_product ->> 'stock')::int;
  if char_length(v_desc) > 200 then perform private.fail('description', 'Описание: не больше 200 символов'); end if;
  if v_image = '' then perform private.fail('image', 'Выберите фото гитары'); end if;
  if not (v_image ~ '^images/[a-z0-9._-]+$' or v_image ~ '^https://' or v_image ~ '^data:image/(png|jpeg|webp);base64,') then
    perform private.fail('image', 'Неподходящее изображение');
  end if;
  if char_length(v_image) > 400000 then perform private.fail('image', 'Фото слишком большое. Выберите другое.'); end if;

  if exists (select 1 from public.products where lower(name) = lower(v_name) and id is distinct from v_id) then
    perform private.fail('name', 'Гитара с таким названием уже есть в каталоге');
  end if;

  if v_id is null then
    v_slug := btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), '-');
    if v_slug = '' or exists (select 1 from public.products where slug = v_slug) then
      v_slug := coalesce(nullif(v_slug, ''), 'guitar') || '-' || substr(md5(random()::text), 1, 5);
    end if;
    insert into public.products (slug, name, type, description, price, stock, image, sort)
    values (v_slug, v_name, v_type, v_desc, v_price, v_stock, v_image,
            (select coalesce(max(sort), 0) + 10 from public.products))
    returning * into r;
  else
    update public.products
    set name = v_name, type = v_type, description = v_desc, price = v_price, stock = v_stock, image = v_image, updated_at = now()
    where id = v_id
    returning * into r;
    if r.id is null then perform private.fail('id', 'Товар не найден'); end if;
  end if;
  return row_to_json(r)::jsonb;
end $$;

-- Скрыть товар с сайта / вернуть обратно (вместо удаления: история заказов не ломается)
create or replace function public.staff_set_product_active(p_token text, p_id bigint, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token); r public.products;
begin
  update public.products set is_active = p_active, updated_at = now() where id = p_id returning * into r;
  if r.id is null then perform private.fail('id', 'Товар не найден'); end if;
  return row_to_json(r)::jsonb;
end $$;

-- Быстро изменить остаток: +1, −1, +5 …
create or replace function public.staff_change_stock(p_token text, p_id bigint, p_delta int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token); r public.products;
begin
  update public.products set stock = least(greatest(stock + p_delta, 0), 999), updated_at = now()
  where id = p_id returning * into r;
  if r.id is null then perform private.fail('id', 'Товар не найден'); end if;
  return row_to_json(r)::jsonb;
end $$;

create or replace function public.staff_leads(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  return coalesce((
    select jsonb_agg(row_to_json(t) order by t.id desc) from (
      select l.id, l.status, l.created_at, d.city as dealer_city,
             private.decrypt(l.name) as name, private.decrypt(l.phone) as phone,
             private.decrypt(l.email) as email, private.decrypt(l.message) as message
      from public.leads l join public.dealers d on d.id = l.dealer_id
      order by l.id desc limit 200) t), '[]'::jsonb);
end $$;

create or replace function public.staff_set_lead_status(p_token text, p_id bigint, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  if p_status not in ('new', 'in_progress', 'closed') then perform private.fail('status', 'Неизвестный статус'); end if;
  update public.leads set status = p_status where id = p_id;
  return jsonb_build_object('id', p_id, 'status', p_status);
end $$;

create or replace function public.staff_subscribers(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'email', private.decrypt(email), 'created_at', created_at) order by id desc)
    from public.subscribers), '[]'::jsonb);
end $$;

create or replace function public.staff_delete_subscriber(p_token text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token);
begin
  delete from public.subscribers where id = p_id;
end $$;

-- Сотрудники (только администратор)
create or replace function public.staff_list(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token, true);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'login', login, 'full_name', full_name, 'role', role,
      'is_active', is_active, 'last_login_at', last_login_at, 'created_at', created_at) order by id)
    from private.staff), '[]'::jsonb);
end $$;

create or replace function public.staff_create(p_token text, p_login text, p_full_name text, p_password text, p_role text default 'cashier')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s private.staff := private.staff_by_token(p_token, true);
  v_login text := lower(btrim(coalesce(p_login, '')));
  v_id bigint;
begin
  if v_login !~ '^[a-z0-9._-]{3,32}$' then
    perform private.fail('login', 'Логин: 3–32 латинские буквы, цифры, точка или дефис');
  end if;
  if exists (select 1 from private.staff where login = v_login) then
    perform private.fail('login', 'Такой логин уже занят');
  end if;
  perform private.check_password_rules(p_password);
  if p_role not in ('admin', 'cashier') then perform private.fail('role', 'Выберите роль'); end if;
  insert into private.staff (login, full_name, role, password_hash)
  values (v_login, private.clean_name(p_full_name, 'full_name'), p_role, private.hash_password(p_password))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'login', v_login);
end $$;

create or replace function public.staff_update(p_token text, p_id bigint, p_role text, p_active boolean, p_new_password text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s private.staff := private.staff_by_token(p_token, true);
begin
  if p_id = s.id and (p_active is false or p_role <> 'admin') then
    perform private.fail('id', 'Нельзя отключить себя или снять с себя роль администратора');
  end if;
  if p_role not in ('admin', 'cashier') then perform private.fail('role', 'Выберите роль'); end if;
  if nullif(p_new_password, '') is not null then
    perform private.check_password_rules(p_new_password);
    update private.staff set password_hash = private.hash_password(p_new_password), failed_attempts = 0, locked_until = null where id = p_id;
    delete from private.staff_sessions where staff_id = p_id;
  end if;
  update private.staff set role = p_role, is_active = p_active where id = p_id;
  if not p_active then delete from private.staff_sessions where staff_id = p_id; end if;
  return jsonb_build_object('id', p_id);
end $$;

-- ---------- Лента событий для Realtime ----------
create or replace function private.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activity (kind, action, ref_id)
  values (tg_argv[0], lower(tg_op), new.id);
  return new;
end $$;

drop trigger if exists orders_activity on public.orders;
create trigger orders_activity after insert or update of status on public.orders
  for each row execute function private.log_activity('order');
drop trigger if exists leads_activity on public.leads;
create trigger leads_activity after insert or update of status on public.leads
  for each row execute function private.log_activity('lead');
drop trigger if exists subscribers_activity on public.subscribers;
create trigger subscribers_activity after insert on public.subscribers
  for each row execute function private.log_activity('subscriber');

-- ---------- 7. Права доступа ----------
alter table public.products    enable row level security;
alter table public.dealers     enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.leads       enable row level security;
alter table public.subscribers enable row level security;
alter table public.activity    enable row level security;
alter table private.staff          enable row level security;
alter table private.staff_sessions enable row level security;

-- Через API можно только ЧИТАТЬ каталог, дилеров и ленту событий. Всё остальное — через функции выше.
drop policy if exists "products are public" on public.products;
create policy "products are public" on public.products for select using (true);
drop policy if exists "dealers are public" on public.dealers;
create policy "dealers are public" on public.dealers for select using (true);
drop policy if exists "activity is public" on public.activity;
create policy "activity is public" on public.activity for select using (true);

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.orders, public.order_items, public.leads, public.subscribers from anon, authenticated';
    execute 'revoke insert, update, delete, truncate on public.products, public.dealers, public.activity from anon, authenticated';
    execute 'grant select on public.products, public.dealers, public.activity to anon, authenticated';
    execute 'revoke all on all tables in schema private from anon, authenticated';
    execute 'revoke all on all functions in schema private from anon, authenticated, public';
    execute 'revoke execute on function public.setup_admin(text, text, text) from anon, authenticated, public';
  end if;
end $$;

-- Realtime: сайт получает новые цены и остатки, касса — новые заказы и заявки
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'products') then
      alter publication supabase_realtime add table public.products;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'activity') then
      alter publication supabase_realtime add table public.activity;
    end if;
  end if;
end $$;

-- ---------- 8. Начальные данные ----------
insert into public.products (slug, name, type, description, price, stock, image, sort) values
  ('stratocaster',   'Stratocaster',   'guitar', 'Универсальный звук и комфорт для любой сцены', 346000, 6, 'images/stratocaster.png',   10),
  ('telecaster',     'Telecaster',     'guitar', 'Яркий прямой тембр для рока и кантри',         329000, 5, 'images/telecaster.png',     20),
  ('jazzmaster',     'Jazzmaster',     'guitar', 'Мягкий объёмный звук с характером',            385000, 3, 'images/jazzmaster.png',     30),
  ('mustang',        'Mustang',        'guitar', 'Компактный корпус и живая атака',              298000, 4, 'images/mustang.png',        40),
  ('jazz-bass',      'Jazz Bass',      'bass',   'Тёплый и чёткий бас для любого жанра',         372000, 2, 'images/jazz-bass.png',      50),
  ('precision-bass', 'Precision Bass', 'bass',   'Классика баса: плотный мощный низ',            361000, 5, 'images/precision-bass.png', 60)
on conflict (slug) do nothing;

insert into public.dealers (city_slug, city, address, phone, hours) values
  ('almaty',    'Almaty',    'пр. Абая, 150',       '+7 700 000 00 01', 'Ежедневно 10:00–20:00'),
  ('astana',    'Astana',    'пр. Туран, 37',       '+7 700 000 00 02', 'Ежедневно 10:00–20:00'),
  ('shymkent',  'Shymkent',  'ул. Кунаева, 12',     '+7 700 000 00 03', 'Ежедневно 10:00–19:00'),
  ('karaganda', 'Karaganda', 'пр. Бухар-Жырау, 54', '+7 700 000 00 04', 'Пн–Сб 11:00–19:00')
on conflict (city_slug) do nothing;

-- Несколько демо-заказов, чтобы касса не была пустой (только при первом запуске)
do $$
begin
  if not exists (select 1 from public.orders) then
    perform private.create_order('site', '[{"product":"stratocaster","quantity":1}]', 'Айдар Сейтказиев', '+7 701 555 12 34', 'Алматы, ул. Сатпаева, 22, кв. 5', 'online', 'done', null);
    perform private.create_order('site', '[{"product":"jazz-bass","quantity":1},{"product":"mustang","quantity":1}]', 'Мария Ковалёва', '+7 705 311 22 90', 'Астана, пр. Мангилик Ел, 8', 'online', 'shipped', null);
    perform private.create_order('site', '[{"product":"telecaster","quantity":1}]', 'Анна Ли', '+7 702 908 47 15', 'Караганда, пр. Строителей, 3', 'online', 'new', null);
  end if;
end $$;
