// Edge Function: valida la solicitud, adjunta una evaluación opcional y registra el caso para revisión humana.
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const CATS = ["hueco", "grieta", "tapa", "anden"];
const DEVICE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PROMPT = `Verificas reportes ciudadanos de daños viales en Colombia. Analiza la foto y responde SOLO un JSON, sin texto extra:
{"is_road_damage":boolean,"category":"hueco|grieta|tapa|anden|otro","severity":1|2|3,"confidence":0-1,"is_screenshot_or_stock":boolean,"has_people_or_plates":boolean,"reason":"máx 120 caracteres"}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const apiKey = req.headers.get("apikey");
    const isGuest = !token || token === apiKey || token === Deno.env.get("SUPABASE_ANON_KEY");
    let reporterId: string | null = null;
    if (!isGuest) {
      const { data: authData, error: authError } = await sb.auth.getUser(token);
      if (authError || !authData.user) {
        return reply({ status: "no_autorizado", message: "Tu sesión no es válida. Inicia sesión e inténtalo de nuevo." }, 401);
      }
      reporterId = authData.user.id;
    }

    const { lat, lng, category, severity, photos, neighborhood, street_address, address_hint, device_id } = await req.json();
    const ok = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      && CATS.includes(category) && [1, 2, 3].includes(severity)
      && typeof neighborhood === "string" && neighborhood.trim().length >= 2 && neighborhood.trim().length <= 80
      && typeof street_address === "string" && street_address.trim().length >= 3 && street_address.trim().length <= 160
      && (typeof address_hint === "undefined" || address_hint === null
        || (typeof address_hint === "string" && address_hint.length <= 140));
    const validPhotos = Array.isArray(photos) && photos.length >= 1 && photos.length <= 5
      && photos.every((photo: unknown) =>
        typeof photo === "string" && photo.length > 0 && photo.length <= 2_800_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(photo))
      && photos.reduce((total: number, photo: string) => total + photo.length, 0) <= 5_500_000;
    if (!ok || !validPhotos || (isGuest && (typeof device_id !== "string" || !DEVICE.test(device_id)))) {
      return reply({ status: "invalido", message: "Completa barrio, dirección, ubicación y al menos una foto válida." });
    }

    const photoBytes: Uint8Array[] = [];
    for (const encodedPhoto of photos as string[]) {
      const binary = atob(encodedPhoto);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      if (bytes.length > 2 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
        return reply({ status: "invalido", message: "Cada foto debe ser JPEG y pesar máximo 2 MB." });
      }
      photoBytes.push(bytes);
    }

    const photoPaths = photos.map(() => `${crypto.randomUUID()}.jpg`);
    const { data, error } = await sb.rpc("submit_report", {
      p_lng: lng, p_lat: lat, p_category: category, p_severity: severity, p_photos: photoPaths,
      p_neighborhood: neighborhood.trim().slice(0, 80),
      p_street_address: street_address.trim().slice(0, 160),
      p_hint: typeof address_hint === "string" ? address_hint.slice(0, 140) : null,
      p_verdict: null, p_device: typeof device_id === "string" ? device_id.slice(0, 64) : null,
      p_reporter: reporterId,
    });
    if (error?.message.includes("OUT_OF_ZONE")) {
      return reply({ status: "fuera_de_zona", message: "Esa ubicación está fuera de las zonas activas." });
    }
    if (error?.message.includes("GUEST_DAILY_LIMIT")) {
      return reply({ status: "limite", message: "Ya alcanzaste los 3 reportes de hoy sin cuenta. Inicia sesión para continuar." });
    }
    if (error?.message.includes("DEVICE_REQUIRED")) {
      return reply({ status: "invalido", message: "No pudimos identificar este dispositivo para aplicar el límite diario. Revisa la configuración del navegador." });
    }
    if (error) throw error;

    const result = data?.[0];
    if (result?.merged) {
      return reply({ status: "confirmado", message: "Ya existía un reporte aquí. Sumamos tu confirmación." });
    }

    const uploadedPaths: string[] = [];
    for (const [index, path] of photoPaths.entries()) {
      const { error: uploadError } = await sb.storage.from("report-photos").upload(path, photoBytes[index], {
        contentType: "image/jpeg",
        upsert: false,
      });
      if (uploadError) {
        if (uploadedPaths.length > 0) {
          const { error: removeError } = await sb.storage.from("report-photos").remove(uploadedPaths);
          if (removeError) console.error("storage_cleanup_error", removeError);
        }
        const { error: deleteError } = await sb.from("reports").delete().eq("id", result.report_id);
        if (deleteError) console.error("report_cleanup_error", deleteError);
        throw uploadError;
      }
      uploadedPaths.push(path);
    }

    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (anthropicKey) {
      try {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "x-api-key": anthropicKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({
            model: Deno.env.get("AI_MODEL") ?? "claude-haiku-5-5", max_tokens: 300,
            messages: [{ role: "user", content: [
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data: encodeBase64(photoBytes[0]) } },
              { type: "text", text: PROMPT }] }],
          }),
        });
        if (!res.ok) throw new Error(`Anthropic API respondió HTTP ${res.status}`);
        const text = (await res.json()).content?.[0]?.text ?? "";
        const verdict = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? "null");
        const { error: verdictError } = await sb.from("reports").update({ ai_verdict: verdict }).eq("id", result.report_id);
        if (verdictError) console.error("ai_verdict_save_error", verdictError);
      } catch (e) { console.error("ai_error", e); }
    }

    return reply({ status: "pendiente", message: "Reporte recibido. Un administrador revisará los datos antes de confirmarlo." });
  } catch (e) {
    console.error(e);
    return reply({ status: "error", message: "Error del servidor. Intenta de nuevo." });
  }
});
