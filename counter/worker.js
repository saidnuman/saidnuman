export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const allowed = env.ARCADE_ORIGIN;
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (origin && origin !== allowed) return new Response(null, { status: 403, headers });
    if (origin === allowed) headers["Access-Control-Allow-Origin"] = allowed;

    if (request.method === "OPTIONS") {
      headers["Access-Control-Allow-Methods"] = "POST, GET";
      headers["Access-Control-Allow-Headers"] = "Content-Type";
      return new Response(null, { status: 204, headers });
    }
    if (request.method === "POST") {
      if (!origin || origin !== allowed) return new Response(null, { status: 403, headers });
      const body = await request.text();
      if (body.length > 120) return new Response(null, { status: 400, headers });
      let id;
      try {
        id = JSON.parse(body)?.id;
      } catch {
        return new Response(null, { status: 400, headers });
      }
      if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
        return new Response(null, { status: 400, headers });
      }
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id.toLowerCase()));
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      await env.DB.prepare("INSERT OR IGNORE INTO arcade_visitors (id) VALUES (?)").bind(hash).run();
    } else if (request.method !== "GET") {
      return new Response(null, { status: 405, headers });
    }
    const unique = await env.DB.prepare("SELECT COUNT(*) AS unique_count FROM arcade_visitors").first("unique_count");
    return Response.json({ unique }, { headers });
  },
};
