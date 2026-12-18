// Supabase Edge Function: dose-scheduler
// pg_cron her dakika pg_net ile çağırır (bkz. migrations/006_cron.sql).
// Kararları SQL'deki scheduler_tick() verir ve bildirimleri tekrar etmeyecek şekilde kaydeder;
// bu fonksiyon yalnızca dönen bildirimleri send-push'a iletir.
// İdempotent olduğu için kimlik istemez: fazladan çağrı yalnızca zamanlayıcıyı erken çalıştırır,
// aynı bildirim iki kez gitmez. Deploy: --no-verify-jwt

// deno-lint-ignore no-explicit-any
const env = (k: string): string => (globalThis as any).Deno?.env.get(k) ?? ''

type Message = { user_ids: string[]; title: string; body: string; url?: string; tag?: string }

function adminHeaders(key: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`
  return h
}

async function handler(): Promise<Response> {
  const url = env('SUPABASE_URL')
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')
  const started = Date.now()

  const tick = await fetch(`${url}/rest/v1/rpc/scheduler_tick`, {
    method: 'POST',
    headers: adminHeaders(serviceKey),
    body: '{}',
  })
  if (!tick.ok) {
    const detail = await tick.text()
    console.error('scheduler_tick hatası', tick.status, detail)
    return Response.json({ error: 'scheduler_tick', status: tick.status, detail }, { status: 500 })
  }
  const messages = (await tick.json()) as Message[]

  const results = await Promise.all(
    messages.map(async (m) => {
      const res = await fetch(`${url}/functions/v1/send-push`, {
        method: 'POST',
        headers: { ...adminHeaders(serviceKey), Authorization: `Bearer ${serviceKey}` },
        body: JSON.stringify(m),
      })
      const body = await res.json().catch(() => ({}))
      return { title: m.title, status: res.status, sent: body.sent ?? 0 }
    }),
  )
  if (messages.length) console.log('dose-scheduler', JSON.stringify(results))
  return Response.json({ messages: messages.length, results, ms: Date.now() - started })
}

// deno-lint-ignore no-explicit-any
;(globalThis as any).Deno?.serve(handler)
