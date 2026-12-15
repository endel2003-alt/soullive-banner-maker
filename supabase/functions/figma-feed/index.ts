// 피그마 플러그인 전용 창구: 플러그인 키로 확인한 뒤, 팀이 보낸 작업물 목록과 내용을 준다
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "x-plugin-key, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const key = req.headers.get("x-plugin-key") ?? "";
  if (!/^lbm_[0-9a-z]{20,40}$/.test(key)) return json({ error: "bad_key" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: k } = await db.from("plugin_keys").select("email").eq("key", key).maybeSingle();
  if (!k) return json({ error: "unknown_key" }, 401);
  const { data: allowed } = await db.from("allowed_users").select("email").eq("email", k.email).maybeSingle();
  const dom = String(k.email).split("@")[1] ?? "";
  const { data: okDomain } = await db.from("allowed_domains").select("domain").eq("domain", dom).maybeSingle();
  if (!allowed && !okDomain) return json({ error: "not_allowed" }, 403);
  await db.from("plugin_keys").update({ last_used: new Date().toISOString() }).eq("key", key);

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (req.method === "POST" && id && url.searchParams.has("done")) {
    await db.from("figma_exports").update({ status: "imported", imported_at: new Date().toISOString(), imported_by: k.email }).eq("id", id);
    return json({ ok: true });
  }
  if (!id) {
    const { data, error } = await db.from("figma_exports")
      .select("id,title,banner_count,created_at,created_by,status,imported_at,imported_by")
      .order("created_at", { ascending: false }).limit(40);
    if (error) return json({ error: "list_failed" }, 500);
    return json({ me: k.email, items: data });
  }
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "bad_id" }, 400);
  const { data: row } = await db.from("figma_exports").select("manifest_path,status").eq("id", id).maybeSingle();
  if (!row) return json({ error: "not_found" }, 404);
  const { data: file, error: fe } = await db.storage.from("figma").download(row.manifest_path);
  if (fe || !file) return json({ error: "manifest_missing" }, 404);
  const manifest = JSON.parse(await file.text());
  const names = new Set<string>();
  for (const p of manifest.pages ?? []) for (const f of p.frames ?? []) for (const im of f.imgs ?? []) names.add(im.file);
  const paths = [...names].map((n) => `${id}/${n}`);
  const urls: Record<string, string> = {};
  for (let i = 0; i < paths.length; i += 100) {
    const { data: signed } = await db.storage.from("figma").createSignedUrls(paths.slice(i, i + 100), 3600);
    for (const s of signed ?? []) if (s.signedUrl && s.path) urls[s.path.slice(id.length + 1)] = s.signedUrl;
  }
  return json({ manifest, urls });
});
