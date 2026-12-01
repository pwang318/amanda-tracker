import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isAllowed } from "./authorization.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ADMIN = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const AUTH = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
const TABLES = new Set(["amanda_activities", "rm_director_insights", "face_time_events", "powerbi_import_log"]);
const ALLOWED_ORIGINS = new Set(["https://pwang318.github.io"]);

function response(status: number, payload: unknown, origin: string | null) {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(payload), { status, headers });
}
function cors(origin: string | null) {
  if (origin && !ALLOWED_ORIGINS.has(origin)) return null;
  const headers = new Headers({
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "apikey, authorization, content-type, prefer, x-core-access-key",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}
async function identify(req: Request): Promise<"director" | "rm" | null> {
  const coreKey = req.headers.get("x-core-access-key") || "";
  if (coreKey) {
    const { data, error } = await ADMIN.rpc("core_api_session", { p_key: coreKey });
    if (error) return null;
    return data?.tier === "admin" ? "director" : null;
  }
  const bearer = req.headers.get("authorization") || "";
  const token = bearer.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || token === ANON_KEY) return null;
  const { data, error } = await AUTH.auth.getUser(token);
  if (error || !data.user?.email) return null;
  const email = data.user.email.trim().toLowerCase();
  const { data: approved, error: membershipError } = await ADMIN
    .from("agent_email_team_members").select("email").eq("email", email).maybeSingle();
  if (membershipError || !approved) return null;
  return "rm";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const corsHeaders = cors(origin);
  if (!corsHeaders) return response(403, { error: "origin_forbidden" }, null);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return response(405, { error: "method_not_allowed" }, origin);
  try {
    const input = await req.json();
    const role = await identify(req);
    if (!role) return response(401, { error: "authorized_sign_in_required" }, origin);
    if (input?.action === "session-check") return response(200, { role }, origin);

    const path = String(input?.path || "");
    const table = path.split("?", 1)[0];
    const method = String(input?.method || "GET").toUpperCase();
    if (!TABLES.has(table) || !isAllowed(role, table, method)) {
      return response(403, { error: "role_forbidden" }, origin);
    }
    if (path.length > 12000 || path.includes("..") || path.startsWith("/") || path.includes("#")) {
      return response(400, { error: "invalid_path" }, origin);
    }
    const url = new URL("/rest/v1/" + path, SUPABASE_URL);
    if (url.pathname !== "/rest/v1/" + table) return response(400, { error: "invalid_path" }, origin);
    const queryLimit = Number(url.searchParams.get("limit") || "5000");
    if (!Number.isFinite(queryLimit) || queryLimit < 1) return response(400, { error: "invalid_limit" }, origin);
    url.searchParams.set("limit", String(Math.min(queryLimit, 10000)));

    const upstreamHeaders = new Headers({
      "apikey": SERVICE_ROLE_KEY,
      "Authorization": "Bearer " + SERVICE_ROLE_KEY,
      "Content-Type": "application/json",
      "Prefer": input?.prefer === "return=minimal" ? "return=minimal" : "return=representation",
    });
    let body: string | undefined;
    if (["POST", "PATCH"].includes(method)) {
      const serialized = JSON.stringify(input?.body ?? {});
      if (serialized.length > 512000) return response(413, { error: "payload_too_large" }, origin);
      body = serialized;
    }
    const upstream = await fetch(url, { method, headers: upstreamHeaders, body });
    const result = await upstream.text();
    return new Response(result, { status: upstream.status, headers: new Headers({
      ...Object.fromEntries(corsHeaders.entries()),
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
    }) });
  } catch (_error) {
    return response(400, { error: "invalid_request" }, origin);
  }
});
