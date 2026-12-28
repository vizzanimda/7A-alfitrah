export const config = {
  runtime: "edge"
};

export default async function handler(req) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  };

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method tidak diizinkan. Gunakan POST." }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const body = await req.json();

    // Ambil konfigurasi dari Environment Variables Vercel (lebih aman)
    const rawBaseUrl = process.env.AI_BASE_URL || "https://api.tokenrouter.com/v1";
    const baseUrl = rawBaseUrl.replace(/\/+$/, "").replace(/(\/chat\/completions)+$/i, "");
    const targetUrl = `${baseUrl}/chat/completions`;

    // Prioritaskan API Key dari Vercel Env, fallback ke header Authorization jika belum diset
    const envApiKey = (process.env.AI_API_KEY || "").trim();
    const clientAuth = req.headers.get("authorization") || "";
    const authHeader = envApiKey ? `Bearer ${envApiKey}` : clientAuth;

    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "API Key belum dikonfigurasi di server Vercel." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const upstreamHeaders = {
      "Content-Type": "application/json",
      "Authorization": authHeader
    };

    // Header opsional jika menggunakan OpenRouter
    if (baseUrl.includes("openrouter.ai")) {
      upstreamHeaders["HTTP-Referer"] = req.headers.get("origin") || "https://7a-alfitrah.vercel.app";
      upstreamHeaders["X-OpenRouter-Title"] = "Portal Kelas 7A";
    }

    const upstreamRes = await fetch(targetUrl, {
      method: "POST",
      headers: upstreamHeaders,
      body: JSON.stringify({
        model: body.model || process.env.AI_DEFAULT_MODEL || "deepseek/deepseek-v4.1-flash-1214-free",
        messages: body.messages || [],
        stream: body.stream !== false
      })
    });

    const contentType = upstreamRes.headers.get("content-type") || "application/json";

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: {
        ...corsHeaders,
        "Content-Type": contentType,
        "Cache-Control": "no-cache, no-transform"
      }
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Gagal menghubungi provider AI dari server proxy.", detail: String(err?.message || err) }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
}
