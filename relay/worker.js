// A Cloudflare Worker that hands the game short-lived TURN credentials.
// TURN_KEY_ID and TURN_KEY_TOKEN are Worker secrets; see README, "Voice relay".
const HOURS = 6;
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (!env.ALLOWED_ORIGINS.split(",").includes(origin))
      return new Response("Forbidden", { status: 403 });
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Cache-Control": "no-store",
      Vary: "Origin",
    };
    const fail = (status, error) => Response.json({ error }, { status, headers });
    if (request.method !== "GET") return fail(405, "GET only");
    const { success } = await env.LIMIT.limit({
      key: request.headers.get("CF-Connecting-IP") ?? "unknown",
    });
    if (!success) return fail(429, "Too many requests");
    const answer = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.TURN_KEY_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: HOURS * 3600 }),
      },
    );
    if (!answer.ok) return fail(502, "Relay unavailable");
    const { iceServers } = await answer.json();
    // Browsers refuse port 53 and waste time on it.
    const usable = [iceServers].flat().map((server) => ({
      ...server,
      urls: [server.urls].flat().filter((url) => !/:53(\?|$)/.test(url)),
    }));
    return Response.json({ iceServers: usable }, { headers });
  },
};
