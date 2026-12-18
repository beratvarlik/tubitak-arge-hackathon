-- 006: Her dakika dose-scheduler (pg_cron + pg_net)
-- Önce Edge Function dose-scheduler deploy edilmiş olmalı (README).
-- Proje adresi aşağıda; başka bir projeye kurarken değiştirin.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Tekrar çalıştırılabilir: varsa önce kaldır
select cron.unschedule(jobid) from cron.job where jobname = 'dose-scheduler';

select cron.schedule(
  'dose-scheduler',
  '* * * * *',
  $$
  select net.http_post(
    url     := 'https://ipjwsxwvqsqgamudncjb.supabase.co/functions/v1/dose-scheduler',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  $$
);
