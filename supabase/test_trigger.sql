-- SQL Editor'de çalıştırın: bugünün Sabah dozunu adım adım oynatır ve her adımda
-- dose_instances satırını gösterir. Sonda temizler.

with k as (select to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD') || '_slot1' as key)
insert into events (device_id, device_time, type, slot, dose_key, payload)
select 'istasyon-01', now(), 'REMINDER_STARTED', 1, key, '{"scheduled":"08:00"}' from k;
select dose_key, status, taken_at, water_confirmed, delay_min from dose_instances order by updated_at desc limit 1;
-- beklenen: alerting

with k as (select to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD') || '_slot1' as key)
insert into events (device_id, device_time, type, slot, dose_key, payload)
select 'istasyon-01', now(), t, 1, key, p::jsonb from k, (values
  ('COMPARTMENT_OPENED', '{"steps":341}'),
  ('PILL_TAKEN',         '{"ir_before":2900,"ir_after":700}'),
  ('COMPARTMENT_OPENED', '{"steps":341}'),   -- sırası bozuk: durumu geri almamalı
  ('WATER_CONFIRMED',    '{"level_before":1800,"level_after":1100}'),
  ('DOSE_COMPLETED',     '{"delay_min":12,"water":true}')
) as v(t, p);
select dose_key, status, taken_at, water_confirmed, delay_min from dose_instances order by updated_at desc limit 1;
-- beklenen: completed, taken_at dolu, water_confirmed = true, delay_min = 12

-- Temizlik (bugünkü test kayıtları)
delete from events where dose_key = to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD') || '_slot1';
delete from dose_instances where dose_key = to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD') || '_slot1';
