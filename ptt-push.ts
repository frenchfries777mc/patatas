// Supabase Edge Function "ptt-push": Patatas 알림을 Web Push 로 보내요 (verify_jwt 꺼서 올려요).
// DB 트리거(ptt_push_notify)가 x-push-key 와 함께 {k:'m'|'d', id} 를 보내면 받는 사람들의 기기로 알림을 보내요.
// GET 은 브라우저가 구독할 때 쓰는 공개 키(VAPID public)를 돌려줘요. 키는 처음 한 번 만들어 ptt_push_cfg 에 저장해요.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-push-key", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function cfg(): Promise<Record<string, string>> {
  const r = await db.from("ptt_push_cfg").select("name,val");
  const c: Record<string, string> = {};
  (r.data || []).forEach((x: { name: string; val: string }) => { c[x.name] = x.val; });
  if (!c.vapid_public || !c.vapid_private) {
    const k = webpush.generateVAPIDKeys();
    await db.from("ptt_push_cfg").upsert([{ name: "vapid_public", val: k.publicKey }, { name: "vapid_private", val: k.privateKey }], { onConflict: "name", ignoreDuplicates: true });
    const r2 = await db.from("ptt_push_cfg").select("name,val");
    (r2.data || []).forEach((x: { name: string; val: string }) => { c[x.name] = x.val; });
  }
  return c;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const c = await cfg();
  if (req.method === "GET") return J({ pub: c.vapid_public });
  if (req.method !== "POST") return J({ error: "method" }, 405);
  if (!c.push_key || req.headers.get("x-push-key") !== c.push_key) return J({ error: "no" }, 401);
  let k = "", id = 0;
  try { const b = await req.json(); k = String(b.k || ""); id = Number(b.id) || 0; } catch (_) { /* ignore */ }
  if (!id || (k !== "m" && k !== "d")) return J({ error: "id" }, 400);

  const r = await db.rpc("ptt_push_job", { k, mid: id });
  const rows = (r.data || []) as { sub_id: number; endpoint: string; p256dh: string; auth: string; payload: unknown }[];
  if (!rows.length) return J({ sent: 0 });

  webpush.setVapidDetails(c.vapid_subject || "mailto:noreply@frenchfries777.com", c.vapid_public, c.vapid_private);
  let sent = 0; const dead: number[] = [];
  await Promise.all(rows.map(async (s) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(s.payload), { TTL: 3600 }); sent++; }
    catch (e) { const sc = (e as { statusCode?: number }).statusCode; if (sc === 404 || sc === 410) dead.push(s.sub_id); }
  }));
  if (dead.length) await db.from("ptt_push_subs").delete().in("id", dead);
  return J({ sent, dead: dead.length });
});
