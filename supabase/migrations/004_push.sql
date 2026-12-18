-- 004: Web Push aboneliği kaydı
-- Aynı telefonda hesap değiştirilirse (ör. demo: Ayşe → Mehmet) abonelik yeni kullanıcıya geçmeli.
-- push_subscriptions.endpoint benzersiz ve RLS yalnızca kendi satırını güncelletir; başka kullanıcının
-- satırını devralmak için security definer RPC kullanılır.

create or replace function public.register_push(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Oturum gerekli' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, p_user_agent)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;

revoke all on function public.register_push(text, text, text, text) from public, anon;
grant execute on function public.register_push(text, text, text, text) to authenticated;
