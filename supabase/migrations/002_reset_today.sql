-- =============================================================================
-- "Bugünü sıfırla" (demo): bugünün olaylarını siler, dozları pending yapar ve
-- cihaza RESET_TODAY komutu gönderir (cihaz da kendi "alındı" hafızasını siler).
--
-- Çağıranlar:
--   - Uygulama (hasta veya bağlı takipçi): sunum ekranındaki "Bugünü sıfırla"
--   - Simülatör / ESP32 (anon + x-device-id): npm run sim -- sifirla
--
--   POST /rest/v1/rpc/reset_today  { "p_device_id": "istasyon-01" }
-- Simüle geçmiş (payload.simulated = true) ve önceki günler etkilenmez.
-- =============================================================================

create or replace function public.reset_today(p_device_id text)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_patient  uuid;
  v_prefix   text := to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD') || '_slot%';
  v_events   int;
  v_doses    int;
begin
  select patient_id into v_patient from public.devices where id = p_device_id;
  if not found then
    raise exception 'Cihaz bulunamadı: %', p_device_id;
  end if;

  -- coalesce: başlık/oturum yoksa ifade NULL olur; NULL "izin" sayılmamalı
  if not coalesce(
    (auth.role() = 'anon' and p_device_id = public.request_device_id())
    or public.can_view_patient(v_patient)
    or auth.role() = 'service_role',
    false
  ) then
    raise exception 'Bu cihaz için yetkiniz yok' using errcode = '42501';
  end if;

  delete from public.events
   where device_id = p_device_id
     and device_time >= (now() at time zone 'Europe/Istanbul')::date::timestamp at time zone 'Europe/Istanbul'
     and not coalesce((payload ->> 'simulated')::boolean, false);
  get diagnostics v_events = row_count;

  update public.dose_instances
     set status = 'pending', taken_at = null, water_confirmed = false, delay_min = null, updated_at = now()
   where patient_id = v_patient and dose_key like v_prefix;
  get diagnostics v_doses = row_count;

  insert into public.commands (device_id, type) values (p_device_id, 'RESET_TODAY');

  return json_build_object('deleted_events', v_events, 'reset_doses', v_doses);
end;
$$;

revoke all on function public.reset_today(text) from public;
grant execute on function public.reset_today(text) to anon, authenticated;
