-- =============================================================================
-- Doğrulamalı AI İlaç İstasyonu — ilk şema
--
-- Cihaz (ESP32) sözleşmesi — DEĞİŞMEDİ:
--   events   : ESP32 INSERT eder  (device_id, device_time, type, slot, dose_key, payload)
--   commands : ESP32 status=pending olanları çeker, uygulayınca status='done' yapar
--   devices  : ESP32 kendi satırını 10 sn'de bir günceller (last_seen, state, current_slot, rssi)
--
-- ESP32 / simülatör her istekte şu başlığı gönderir (anon rolün "kendi cihazı"):
--   x-device-id: istasyon-01
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Tablolar
-- -----------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  birth_year  int check (birth_year between 1900 and 2100),
  role        text check (role in ('patient', 'caregiver')), -- null: henüz /rol-sec yapılmadı
  created_at  timestamptz not null default now()
);

create table public.devices (
  id            text primary key,                                   -- 'istasyon-01'
  patient_id    uuid references public.profiles (id) on delete set null,
  name          text not null default 'İlaç İstasyonu',
  last_seen     timestamptz,
  state         text,                                               -- IDLE, ALERTING, ...
  current_slot  int,
  rssi          int,
  demo_mode     boolean not null default false
);

create table public.medications (
  id          bigint generated always as identity primary key,
  patient_id  uuid not null references public.profiles (id) on delete cascade,
  slot        int not null check (slot between 1 and 5),
  label       text not null,                                        -- 'Sabah', 'Öğle', 'Akşam', ...
  drug_name   text not null,
  dose_time   time not null,                                        -- yerel saat (Europe/Istanbul)
  active      boolean not null default true,
  updated_at  timestamptz not null default now(),
  unique (patient_id, slot)
);

create table public.dose_instances (
  id               bigint generated always as identity primary key,
  patient_id       uuid references public.profiles (id) on delete cascade,
  slot             int,
  dose_key         text not null unique,                            -- 'YYYY-MM-DD_slotN'
  scheduled_at     timestamptz,
  status           text not null default 'pending'
                   check (status in ('pending', 'alerting', 'dispensed', 'taken', 'completed', 'missed')),
  taken_at         timestamptz,
  water_confirmed  boolean not null default false,
  delay_min        int,
  updated_at       timestamptz not null default now()
);

create table public.events (
  id           bigint generated always as identity primary key,
  device_id    text not null references public.devices (id),
  created_at   timestamptz not null default now(),
  device_time  timestamptz not null,                                -- ESP32'nin NTP saati
  type         text not null,
  slot         int,
  dose_key     text,
  payload      jsonb not null default '{}',
  patient_id   uuid                                                 -- trigger doldurur; ESP32 göndermez
);

create table public.commands (
  id          bigint generated always as identity primary key,
  device_id   text not null references public.devices (id),
  type        text not null check (type in ('DISPENSE_NOW', 'SYNC_SCHEDULE', 'SET_DEMO_MODE', 'RESET_TODAY')),
  payload     jsonb not null default '{}',
  status      text not null default 'pending' check (status in ('pending', 'done')),
  created_at  timestamptz not null default now(),
  done_at     timestamptz                                           -- trigger doldurur
);

create table public.care_links (
  id                   bigint generated always as identity primary key,
  patient_id           uuid not null references public.profiles (id) on delete cascade,
  caregiver_id         uuid not null references public.profiles (id) on delete cascade,
  relation             text not null check (relation in ('Oğlu/Kızı', 'Doktoru', 'Komşusu', 'Diğer')),
  notify_missed        boolean not null default true,
  notify_double        boolean not null default true,
  notify_unknown_card  boolean not null default true,
  notify_offline       boolean not null default true,
  created_at           timestamptz not null default now(),
  unique (patient_id, caregiver_id),
  check (patient_id <> caregiver_id)
);

create table public.invites (
  code        text primary key check (code ~ '^[0-9]{6}$'),
  patient_id  uuid not null references public.profiles (id) on delete cascade,
  relation    text not null check (relation in ('Oğlu/Kızı', 'Doktoru', 'Komşusu', 'Diğer')),
  expires_at  timestamptz not null default now() + interval '24 hours',
  used_by     uuid references public.profiles (id) on delete set null
);

create table public.push_subscriptions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create table public.notifications_log (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references auth.users (id) on delete cascade,
  kind      text not null,
  dose_key  text not null default '',  -- doza bağlı olmayan bildirimlerde gün anahtarı vb.
  sent_at   timestamptz not null default now(),
  unique (user_id, kind, dose_key)
);

create index events_patient_time_idx on public.events (patient_id, device_time desc);
create index events_dose_key_idx on public.events (dose_key);
create index commands_pending_idx on public.commands (device_id, id) where status = 'pending';
create index dose_instances_patient_idx on public.dose_instances (patient_id, scheduled_at desc);

-- -----------------------------------------------------------------------------
-- Yardımcı fonksiyonlar
-- -----------------------------------------------------------------------------

-- ESP32'nin gönderdiği x-device-id başlığı (PostgREST başlık adlarını küçültür)
create or replace function public.request_device_id()
returns text
language sql stable
as $$
  select nullif(current_setting('request.headers', true)::json ->> 'x-device-id', '')
$$;

-- Kullanıcı bu hastanın verisini görebilir mi? (kendisi ya da bağlı takipçisi)
-- security definer: care_links RLS'ine takılıp döngüye girmesin.
create or replace function public.can_view_patient(p_patient_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select p_patient_id = auth.uid()
      or exists (
        select 1 from public.care_links
        where patient_id = p_patient_id and caregiver_id = auth.uid()
      )
$$;

-- Doz durumlarının sırası: düşük sıradaki olay yüksek durumu geri almaz.
-- missed < completed: cihaz geç de olsa tamamladıysa "tamamlandı" kazanır.
create or replace function public.dose_status_rank(s text)
returns int
language sql immutable
as $$
  select case s
    when 'pending'   then 0
    when 'alerting'  then 1
    when 'dispensed' then 2
    when 'taken'     then 3
    when 'missed'    then 4
    when 'completed' then 5
    else 0
  end
$$;

-- -----------------------------------------------------------------------------
-- Trigger: yeni kullanıcı → profiles satırı (ad soyad kayıt formundan)
-- -----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Trigger: events BEFORE INSERT → patient_id'yi cihazdan doldur
-- -----------------------------------------------------------------------------

create or replace function public.events_fill_patient()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  select d.patient_id into new.patient_id from public.devices d where d.id = new.device_id;
  return new;
end;
$$;

create trigger events_fill_patient
  before insert on public.events
  for each row execute function public.events_fill_patient();

-- -----------------------------------------------------------------------------
-- Trigger: events AFTER INSERT → dose_instances güncelle (yoksa oluştur)
--
--   REMINDER_STARTED   → alerting
--   COMPARTMENT_OPENED → dispensed
--   PILL_TAKEN         → taken + taken_at
--   WATER_CONFIRMED    → water_confirmed = true (en az taken)
--   DOSE_COMPLETED     → completed + delay_min (+ payload.water)
--   DOSE_MISSED        → missed
-- Diğer olaylar (RFID_OK, RFID_DENIED, DOUBLE_DOSE_BLOCKED, PILL_NOT_TAKEN)
-- satırı oluşturur ama durumu değiştirmez.
-- -----------------------------------------------------------------------------

create or replace function public.events_apply_to_dose()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_status      text;
  v_slot        int;
  v_date        date;
  v_scheduled   timestamptz;
begin
  if new.dose_key is null then
    return new;
  end if;

  v_status := case new.type
    when 'REMINDER_STARTED'   then 'alerting'
    when 'COMPARTMENT_OPENED' then 'dispensed'
    when 'PILL_TAKEN'         then 'taken'
    when 'WATER_CONFIRMED'    then 'taken'
    when 'DOSE_COMPLETED'     then 'completed'
    when 'DOSE_MISSED'        then 'missed'
  end; -- null: durum değişmez

  -- dose_key 'YYYY-MM-DD_slotN' → tarih ve slot (olayda slot yoksa anahtardan al)
  v_slot := coalesce(new.slot, nullif(substring(new.dose_key from '_slot([0-9]+)$'), '')::int);
  begin
    v_date := left(new.dose_key, 10)::date;
  exception when others then
    v_date := (new.device_time at time zone 'Europe/Istanbul')::date;
  end;

  select (v_date + m.dose_time) at time zone 'Europe/Istanbul'
    into v_scheduled
    from public.medications m
   where m.patient_id = new.patient_id and m.slot = v_slot;

  insert into public.dose_instances as di (patient_id, slot, dose_key, scheduled_at, status)
  values (new.patient_id, v_slot, new.dose_key, v_scheduled, coalesce(v_status, 'pending'))
  on conflict (dose_key) do update set
    status = case
      when excluded.status is not null
       and public.dose_status_rank(excluded.status) > public.dose_status_rank(di.status)
      then excluded.status
      else di.status
    end,
    patient_id   = coalesce(di.patient_id, excluded.patient_id),
    slot         = coalesce(di.slot, excluded.slot),
    scheduled_at = coalesce(di.scheduled_at, excluded.scheduled_at),
    updated_at   = now();

  -- Ek alanlar (durumdan bağımsız; sırası bozuk gelse de bilgi kaybolmasın)
  if new.type = 'PILL_TAKEN' then
    update public.dose_instances
       set taken_at = coalesce(taken_at, new.device_time)
     where dose_key = new.dose_key;
  elsif new.type = 'WATER_CONFIRMED' then
    update public.dose_instances
       set water_confirmed = true
     where dose_key = new.dose_key;
  elsif new.type = 'DOSE_COMPLETED' then
    update public.dose_instances
       set delay_min       = coalesce((new.payload ->> 'delay_min')::int, delay_min),
           water_confirmed = water_confirmed or coalesce((new.payload ->> 'water')::boolean, false)
     where dose_key = new.dose_key;
  end if;

  return new;
end;
$$;

create trigger events_apply_to_dose
  after insert on public.events
  for each row execute function public.events_apply_to_dose();

-- -----------------------------------------------------------------------------
-- Trigger: commands status → done olunca done_at
-- -----------------------------------------------------------------------------

create or replace function public.commands_set_done_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    new.done_at := now();
  end if;
  return new;
end;
$$;

create trigger commands_set_done_at
  before update on public.commands
  for each row execute function public.commands_set_done_at();

-- medications.updated_at
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger medications_touch
  before update on public.medications
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Cihaz için RPC: ilaç programını oku (ESP32 medications'a doğrudan erişemez)
--   POST /rest/v1/rpc/device_schedule   { "p_device_id": "istasyon-01" }
-- -----------------------------------------------------------------------------

create or replace function public.device_schedule(p_device_id text)
returns table (slot int, label text, drug_name text, dose_time text, active boolean)
language sql stable security definer set search_path = public
as $$
  select m.slot, m.label, m.drug_name, to_char(m.dose_time, 'HH24:MI'), m.active
    from public.medications m
    join public.devices d on d.patient_id = m.patient_id
   where d.id = p_device_id
     and (
       (auth.role() = 'anon' and p_device_id = public.request_device_id())  -- ESP32
       or public.can_view_patient(d.patient_id)                              -- uygulama
       or auth.role() = 'service_role'                                       -- edge function
     )
   order by m.slot
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.profiles           enable row level security;
alter table public.devices            enable row level security;
alter table public.medications        enable row level security;
alter table public.dose_instances     enable row level security;
alter table public.events             enable row level security;
alter table public.commands           enable row level security;
alter table public.care_links         enable row level security;
alter table public.invites            enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notifications_log  enable row level security;

-- profiles: kendisi + takip ettiği hastalar + kendisini takip edenler (Takipçilerim listesi)
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or public.can_view_patient(id)
    or exists (select 1 from public.care_links cl
               where cl.patient_id = (select auth.uid()) and cl.caregiver_id = profiles.id)
  );
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- devices
create policy devices_select on public.devices for select to authenticated
  using (public.can_view_patient(patient_id));
create policy devices_update_patient on public.devices for update to authenticated
  using (patient_id = (select auth.uid())) with check (patient_id = (select auth.uid()));
-- ESP32 (anon): yalnızca kendi satırı. UPDATE ... WHERE için SELECT de gerekir.
create policy devices_select_anon on public.devices for select to anon
  using (id = public.request_device_id());
create policy devices_update_anon on public.devices for update to anon
  using (id = public.request_device_id()) with check (id = public.request_device_id());

-- medications: hasta yönetir, takipçi görür
create policy medications_select on public.medications for select to authenticated
  using (public.can_view_patient(patient_id));
create policy medications_write on public.medications for all to authenticated
  using (patient_id = (select auth.uid())) with check (patient_id = (select auth.uid()));

-- dose_instances: yalnızca okunur (yazan trigger ve sunucu fonksiyonları)
create policy dose_instances_select on public.dose_instances for select to authenticated
  using (public.can_view_patient(patient_id));

-- events: uygulama okur, ESP32 yazar
create policy events_select on public.events for select to authenticated
  using (public.can_view_patient(patient_id));
create policy events_insert_anon on public.events for insert to anon
  with check (device_id = public.request_device_id());

-- commands: hasta ve takipçi gönderir/görür (sunum ekranı takipçi oturumuyla çalışır)
create policy commands_select on public.commands for select to authenticated
  using (exists (select 1 from public.devices d
                 where d.id = commands.device_id and public.can_view_patient(d.patient_id)));
create policy commands_insert on public.commands for insert to authenticated
  with check (status = 'pending'
              and exists (select 1 from public.devices d
                          where d.id = commands.device_id and public.can_view_patient(d.patient_id)));
create policy commands_select_anon on public.commands for select to anon
  using (device_id = public.request_device_id());
create policy commands_update_anon on public.commands for update to anon
  using (device_id = public.request_device_id()) with check (device_id = public.request_device_id());

-- care_links: iki taraf da görür; hasta bağı kaldırır; takipçi kendi tercihlerini değiştirir
create policy care_links_select on public.care_links for select to authenticated
  using (patient_id = (select auth.uid()) or caregiver_id = (select auth.uid()));
create policy care_links_delete on public.care_links for delete to authenticated
  using (patient_id = (select auth.uid()) or caregiver_id = (select auth.uid()));
create policy care_links_update_caregiver on public.care_links for update to authenticated
  using (caregiver_id = (select auth.uid())) with check (caregiver_id = (select auth.uid()));
-- Oluşturma davet RPC'si ile (Prompt 11)

-- invites: hasta kendi davetlerini yönetir (kullanma RPC ile, Prompt 11)
create policy invites_patient on public.invites for all to authenticated
  using (patient_id = (select auth.uid())) with check (patient_id = (select auth.uid()));

-- push_subscriptions: kendi abonelikleri
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- notifications_log: kendi kayıtlarını görür; yazan sunucu (service_role)
create policy notifications_log_select on public.notifications_log for select to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Sütun yetkileri: ESP32 yalnızca kendi durum alanlarını değiştirebilsin
-- -----------------------------------------------------------------------------

revoke all on public.devices  from anon;
revoke all on public.commands from anon;
revoke all on public.events   from anon;
grant select on public.devices to anon;
grant update (last_seen, state, current_slot, rssi, demo_mode) on public.devices to anon;
grant select on public.commands to anon;
grant update (status) on public.commands to anon;
grant insert (device_id, device_time, type, slot, dose_key, payload) on public.events to anon;

-- Diğer tablolara anon erişimi yok
revoke all on public.profiles, public.medications, public.dose_instances, public.care_links,
              public.invites, public.push_subscriptions, public.notifications_log from anon;

grant execute on function public.device_schedule(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Realtime
-- -----------------------------------------------------------------------------

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['events', 'dose_instances', 'devices', 'commands'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
