-- 005: İlaç saati zamanlayıcısı (Edge Function dose-scheduler her dakika çağırır)
--
-- Kararların tamamı burada; fonksiyon idempotent: aynı dakikada kaç kez çağrılırsa çağrılsın
-- notifications_log sayesinde her bildirim bir kez döner. Dönen bildirimleri dose-scheduler gönderir.
--   1) Saat geldi            → hastaya "İlaç zamanı"
--   2) +10 dk (demo: +1)     → hastaya ikinci hatırlatma
--   3) +30 dk (demo: +2)     → cihaz DOSE_MISSED göndermediyse sunucu DOSE_MISSED olayı yazar
--                              (dose_instances'ı yine events trigger'ı günceller) → takipçilere bildirim
--   4) last_seen 5 dk'dan eski → takipçilere "istasyona ulaşılamıyor" (günde bir kez)
-- Not: dose_instances satırı burada açılmaz (tek kaynak cihaz olayları); satırı olmayan doz arayüzde "Bekliyor"dur.

-- Bildirimi bir kez kaydet: ilk kez kaydedildiyse true
create or replace function public.notify_once(p_user uuid, p_kind text, p_key text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  insert into public.notifications_log (user_id, kind, dose_key)
  values (p_user, p_kind, p_key)
  on conflict (user_id, kind, dose_key) do nothing;
  get diagnostics n = row_count;
  return n = 1;
end;
$$;

create or replace function public.scheduler_tick(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day     date := (p_now at time zone 'Europe/Istanbul')::date;
  v_out     jsonb := '[]'::jsonb;
  r         record;
  cg        record;
  v_due     timestamptz;
  v_elapsed interval;
  v_key     text;
  v_status  text;
  v_second  interval;
  v_miss    interval;
  v_grace   interval;
  v_hhmm    text;
  v_first   text;
begin
  -- 1-3) Bugünün dozları
  for r in
    select m.patient_id, m.slot, m.label, m.dose_time,
           d.id as device_id, coalesce(d.demo_mode, false) as demo, d.last_seen, p.full_name
      from public.medications m
      join public.profiles p on p.id = m.patient_id
      left join public.devices d on d.patient_id = m.patient_id
     where m.active
     order by m.patient_id, m.dose_time
  loop
    v_due := (v_day + r.dose_time) at time zone 'Europe/Istanbul';
    v_elapsed := p_now - v_due;
    continue when v_elapsed < interval '0';

    v_key    := to_char(v_day, 'YYYY-MM-DD') || '_slot' || r.slot;
    v_hhmm   := to_char(r.dose_time, 'HH24:MI');
    v_first  := split_part(coalesce(nullif(trim(r.full_name), ''), 'Hasta'), ' ', 1);
    v_second := case when r.demo then interval '1 minute' else interval '10 minutes' end;
    v_miss   := case when r.demo then interval '2 minutes' else interval '30 minutes' end;
    -- Cihaz çevrimiçiyse kaçırmayı önce kendisi bildirsin diye 1 dk pay
    v_grace  := case when r.last_seen > p_now - interval '30 seconds' then interval '1 minute' else interval '0' end;

    select di.status into v_status
      from public.dose_instances di
     where di.dose_key = v_key and di.patient_id = r.patient_id;
    v_status := coalesce(v_status, 'pending');

    -- İlaç henüz alınmadı (taken/completed değil)
    if v_status in ('pending', 'alerting', 'dispensed') then
      if v_elapsed < v_second then
        if public.notify_once(r.patient_id, 'dose_due', v_key) then
          v_out := v_out || jsonb_build_object(
            'user_ids', jsonb_build_array(r.patient_id),
            'title', 'İlaç zamanı · ' || v_hhmm,
            'body', r.label || ' ilacınızın zamanı. İstasyondaki kartınızı okutun.',
            'url', '/hasta', 'tag', v_key);
        end if;
      elsif v_elapsed < v_miss then
        if public.notify_once(r.patient_id, 'dose_reminder', v_key) then
          v_out := v_out || jsonb_build_object(
            'user_ids', jsonb_build_array(r.patient_id),
            'title', 'Hatırlatma · ' || v_hhmm,
            'body', r.label || ' ilacınızı henüz almadınız. İstasyondaki kartınızı okutun.',
            'url', '/hasta', 'tag', v_key);
        end if;
      elsif v_elapsed >= v_miss + v_grace then
        if r.device_id is not null then
          insert into public.events (device_id, device_time, type, slot, dose_key, payload)
          values (r.device_id, p_now, 'DOSE_MISSED', r.slot, v_key,
                  jsonb_build_object('source', 'server', 'scheduled', v_hhmm));
        end if;
        v_status := 'missed';
      end if;
    end if;

    -- Kaçırıldı (cihaz ya da sunucu işaretlemiş olabilir) → takipçilere bir kez
    if v_status = 'missed' then
      for cg in
        select cl.caregiver_id from public.care_links cl
         where cl.patient_id = r.patient_id and cl.notify_missed
      loop
        if public.notify_once(cg.caregiver_id, 'missed', v_key) then
          v_out := v_out || jsonb_build_object(
            'user_ids', jsonb_build_array(cg.caregiver_id),
            'title', 'Doz kaçırıldı',
            'body', v_first || ' ' || lower(r.label) || ' ilacını almadı (' || v_hhmm || ').',
            'url', '/takipci?hasta=' || r.patient_id, 'tag', v_key || '-missed');
        end if;
      end loop;
    end if;
  end loop;

  -- 4) İstasyona ulaşılamıyor (günde bir kez)
  for r in
    select d.id, d.patient_id, d.last_seen, p.full_name
      from public.devices d
      join public.profiles p on p.id = d.patient_id
     where d.last_seen is not null and d.last_seen < p_now - interval '5 minutes'
  loop
    for cg in
      select cl.caregiver_id from public.care_links cl
       where cl.patient_id = r.patient_id and cl.notify_offline
    loop
      if public.notify_once(cg.caregiver_id, 'device_offline', to_char(v_day, 'YYYY-MM-DD')) then
        v_out := v_out || jsonb_build_object(
          'user_ids', jsonb_build_array(cg.caregiver_id),
          'title', 'İlaç istasyonuna ulaşılamıyor',
          'body', coalesce(nullif(trim(r.full_name), ''), 'Hasta') || ' için istasyon '
                  || floor(extract(epoch from p_now - r.last_seen) / 60)::int
                  || ' dakikadır bağlantı kurmuyor. Fişini ve Wi‑Fi bağlantısını kontrol edin.',
          'url', '/takipci?hasta=' || r.patient_id, 'tag', 'offline-' || r.id);
      end if;
    end loop;
  end loop;

  return v_out;
end;
$$;

revoke all on function public.notify_once(uuid, text, text) from public, anon, authenticated;
revoke all on function public.scheduler_tick(timestamptz) from public, anon, authenticated;
grant execute on function public.notify_once(uuid, text, text) to service_role;
grant execute on function public.scheduler_tick(timestamptz) to service_role;

-- İlaç programı değişince cihaza SYNC_SCHEDULE (cihaz aynı dakikada ötsün).
-- Bekleyen bir SYNC komutu zaten varsa yenisi eklenmez.
create or replace function public.medications_sync_device()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.commands (device_id, type)
  select d.id, 'SYNC_SCHEDULE'
    from public.devices d
   where d.patient_id = coalesce(new.patient_id, old.patient_id)
     and not exists (select 1 from public.commands c
                      where c.device_id = d.id and c.type = 'SYNC_SCHEDULE' and c.status = 'pending');
  return null;
end;
$$;

drop trigger if exists medications_sync_device on public.medications;
create trigger medications_sync_device
  after insert or update or delete on public.medications
  for each row execute function public.medications_sync_device();
