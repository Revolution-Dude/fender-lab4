/**
 * Настройки подключения к базе данных Supabase.
 *
 * Где взять значения: Supabase → ваш проект → Project Settings → API (или кнопка «Connect»):
 *   SUPABASE_URL — «Project URL», вида https://abcdefghijk.supabase.co
 *   SUPABASE_KEY — публичный ключ «anon public» (начинается с eyJ…) или «Publishable key» (sb_publishable_…)
 *
 * Этот ключ публичный и предназначен для браузера: он даёт только то, что разрешено
 * правилами в supabase/schema.sql (читать каталог и вызывать функции заказа).
 * НИКОГДА не вставляйте сюда ключ service_role / secret.
 */
window.FENDER_CONFIG = {
  SUPABASE_URL: 'https://gieuzboejwwabwpkbmni.supabase.co',
  SUPABASE_KEY: 'sb_publishable_a-4LG4WY68M_ATVDhZKTeQ_NUZplZni',
};
