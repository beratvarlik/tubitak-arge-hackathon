-- =============================================================================
-- Demo verisi — tekrar çalıştırılabilir (önce eski demo verisini siler)
--
-- Demo hesapları (şifre: Demo1234!)
--   ayse.demo@example.com    → Ayşe Yılmaz (hasta, 1954)
--   mehmet.demo@example.com  → Mehmet Yılmaz (takipçi, oğlu)
--
-- 14 günlük simüle geçmiş (bugün hariç, bugün cihazdan canlı gelir):
--   - ilk 11 gün düzenli, 0-15 dk gecikme
--   - son 3 gün akşam dozu 90-140 dk gecikmeli
--   - 1 kaçırılmış doz (2 gün önce, Öğle)
--   - 1 çift doz denemesi (dün, Sabah)
-- Tüm simüle olayların payload'ında "simulated": true var.
-- =============================================================================

-- Sabit kimlikler
-- Ayşe   : 11111111-1111-4111-8111-111111111111
-- Mehmet : 22222222-2222-4222-8222-222222222222

-- -----------------------------------------------------------------------------
-- Temizlik
-- -----------------------------------------------------------------------------
delete from public.events   where device_id = 'istasyon-01';
delete from public.commands where device_id = 'istasyon-01';
delete from public.devices  where id = 'istasyon-01';
delete from auth.users where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
-- (profiles, medications, dose_instances, care_links cascade ile silinir)

-- -----------------------------------------------------------------------------
-- Kullanıcılar (Supabase Auth). profiles satırı handle_new_user trigger'ıyla oluşur.
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
   'ayse.demo@example.com', crypt('Demo1234!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Ayşe Yılmaz"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
   'mehmet.demo@example.com', crypt('Demo1234!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Mehmet Yılmaz"}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   '{"sub":"11111111-1111-4111-8111-111111111111","email":"ayse.demo@example.com","email_verified":true}',
   'email', now(), now(), now()),
  (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222',
   '{"sub":"22222222-2222-4222-8222-222222222222","email":"mehmet.demo@example.com","email_verified":true}',
   'email', now(), now(), now());

update public.profiles set role = 'patient',   birth_year = 1954 where id = '11111111-1111-4111-8111-111111111111';
update public.profiles set role = 'caregiver', birth_year = 1981 where id = '22222222-2222-4222-8222-222222222222';

-- -----------------------------------------------------------------------------
-- Bağ, cihaz, ilaçlar
-- -----------------------------------------------------------------------------
insert into public.care_links (patient_id, caregiver_id, relation)
values ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'Oğlu/Kızı');

insert into public.devices (id, patient_id, name, state)
values ('istasyon-01', '11111111-1111-4111-8111-111111111111', 'Ayşe Hanım''ın istasyonu', 'IDLE');

insert into public.medications (patient_id, slot, label, drug_name, dose_time)
values
  ('11111111-1111-4111-8111-111111111111', 1, 'Sabah', 'Metformin 500 mg',   '08:00'),
  ('11111111-1111-4111-8111-111111111111', 2, 'Öğle',  'Ramipril 5 mg',      '13:00'),
  ('11111111-1111-4111-8111-111111111111', 3, 'Akşam', 'Atorvastatin 20 mg', '20:00');

-- -----------------------------------------------------------------------------
-- 14 günlük simüle geçmiş: olaylar gerçek cihaz sırasıyla yazılır,
-- dose_instances satırlarını trigger üretir.
-- -----------------------------------------------------------------------------
do $$
declare
  v_today      date := (now() at time zone 'Europe/Istanbul')::date;
  v_day        date;
  d            int;          -- kaç gün önce (14 → 1)
  m            record;
  v_key        text;
  v_sched      timestamptz;  -- planlanan an
  v_delay      int;          -- dk
  v_t          timestamptz;  -- kart okutma anı
  v_water      boolean;
  v_hhmm       text;
  v_ir_before  int;
  v_level      int;
begin
  perform setseed(0.42);  -- her seferinde aynı "rastgele" geçmiş

  for d in reverse 14..1 loop
    v_day := v_today - d;

    for m in
      select slot, dose_time from public.medications
       where patient_id = '11111111-1111-4111-8111-111111111111'
       order by slot
    loop
      v_key   := to_char(v_day, 'YYYY-MM-DD') || '_slot' || m.slot;
      v_sched := (v_day + m.dose_time) at time zone 'Europe/Istanbul';
      v_hhmm  := to_char(m.dose_time, 'HH24:MI');

      insert into public.events (device_id, device_time, type, slot, dose_key, payload)
      values ('istasyon-01', v_sched, 'REMINDER_STARTED', m.slot, v_key,
              jsonb_build_object('scheduled', v_hhmm, 'simulated', true));

      -- 2 gün önce Öğle: kaçırıldı
      if d = 2 and m.slot = 2 then
        insert into public.events (device_id, device_time, type, slot, dose_key, payload)
        values ('istasyon-01', v_sched + interval '30 minutes', 'DOSE_MISSED', m.slot, v_key,
                jsonb_build_object('scheduled', v_hhmm, 'simulated', true));
        continue;
      end if;

      -- Gecikme: son 3 gün akşam 90-140 dk, diğerleri 0-15 dk
      if d <= 3 and m.slot = 3 then
        v_delay := 90 + floor(random() * 51)::int;
      else
        v_delay := floor(random() * 16)::int;
      end if;

      v_water     := random() > 0.1;  -- ~%90 suyla içildi
      v_ir_before := 2700 + floor(random() * 400)::int;
      v_level     := 1700 + floor(random() * 300)::int;
      v_t         := v_sched + make_interval(mins => v_delay);

      insert into public.events (device_id, device_time, type, slot, dose_key, payload) values
        ('istasyon-01', v_t, 'RFID_OK', m.slot, v_key,
         jsonb_build_object('uid', 'A1B2C3D4', 'simulated', true)),
        ('istasyon-01', v_t + interval '6 seconds', 'COMPARTMENT_OPENED', m.slot, v_key,
         jsonb_build_object('steps', 341, 'simulated', true)),
        ('istasyon-01', v_t + interval '25 seconds', 'PILL_TAKEN', m.slot, v_key,
         jsonb_build_object('ir_before', v_ir_before, 'ir_after', 650 + floor(random() * 150)::int, 'simulated', true));

      if v_water then
        insert into public.events (device_id, device_time, type, slot, dose_key, payload)
        values ('istasyon-01', v_t + interval '70 seconds', 'WATER_CONFIRMED', m.slot, v_key,
                jsonb_build_object('level_before', v_level, 'level_after', v_level - 500 - floor(random() * 300)::int,
                                   'simulated', true));
      end if;

      insert into public.events (device_id, device_time, type, slot, dose_key, payload)
      values ('istasyon-01',
              v_t + case when v_water then interval '75 seconds' else interval '5 minutes 25 seconds' end,
              'DOSE_COMPLETED', m.slot, v_key,
              jsonb_build_object('delay_min', v_delay, 'water', v_water, 'simulated', true));

      -- Dün Sabah: 45 dk sonra kart tekrar okutuldu → çift doz engellendi
      if d = 1 and m.slot = 1 then
        insert into public.events (device_id, device_time, type, slot, dose_key, payload)
        values ('istasyon-01', v_t + interval '45 minutes', 'DOUBLE_DOSE_BLOCKED', m.slot, v_key,
                jsonb_build_object('taken_at', to_char(v_t at time zone 'Europe/Istanbul', 'HH24:MI'), 'simulated', true));
      end if;
    end loop;
  end loop;
end;
$$;
