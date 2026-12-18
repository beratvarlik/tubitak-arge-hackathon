-- =============================================================================
-- Açık tablo yetkileri
--
-- Yeni Supabase projeleri public şemasındaki tablolara anon/authenticated için
-- otomatik yetki vermiyor. Yetki yoksa RLS'e hiç sıra gelmez: "permission denied".
-- Burada uygulamanın ihtiyacı kadar yetki verilir; hangi satırın görüneceğine
-- yine RLS politikaları (001_init.sql) karar verir.
-- Tekrar çalıştırılabilir.
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Politikalarda çağrılan yardımcı fonksiyonlar
grant execute on function public.request_device_id()     to anon, authenticated, service_role;
grant execute on function public.can_view_patient(uuid)  to anon, authenticated, service_role;
grant execute on function public.dose_status_rank(text)  to anon, authenticated, service_role;
grant execute on function public.device_schedule(text)   to anon, authenticated, service_role;
grant execute on function public.reset_today(text)       to anon, authenticated, service_role;

-- Uygulama kullanıcıları (authenticated)
grant select, insert, update          on public.profiles           to authenticated;
grant select                          on public.devices            to authenticated;
grant update (name, demo_mode)        on public.devices            to authenticated;
grant select, insert, update, delete  on public.medications        to authenticated;
grant select                          on public.dose_instances     to authenticated;
grant select                          on public.events             to authenticated;
grant select, insert                  on public.commands           to authenticated;
grant select, update, delete          on public.care_links         to authenticated;
grant select, insert, update, delete  on public.invites            to authenticated;
grant select, insert, update, delete  on public.push_subscriptions to authenticated;
grant select                          on public.notifications_log  to authenticated;

-- ESP32 / simülatör (anon) — 001'deki sütun yetkileriyle aynı, burada da garantiye alınır
grant select                                                     on public.devices  to anon;
grant update (last_seen, state, current_slot, rssi, demo_mode)   on public.devices  to anon;
grant select                                                     on public.commands to anon;
grant update (status)                                            on public.commands to anon;
grant insert (device_id, device_time, type, slot, dose_key, payload) on public.events to anon;

-- Edge Function'lar (service_role RLS'i atlar, ama tablo yetkisi yine gerekir)
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Identity sütunlu tablolara INSERT için
grant usage on all sequences in schema public to authenticated, anon;
